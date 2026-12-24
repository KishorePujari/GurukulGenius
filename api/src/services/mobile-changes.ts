import {env} from '../config.js';
import {mode,workerCode} from './routing.js';
import * as queue from '../repositories/mobile-changes.js';
import {refreshHint} from './firebase-push.js';
import type {Message} from 'firebase-admin/messaging';

const policies:Record<string,[string,string[],string[]?]>={
  roster:['attendance.manage',['ATTENDANCE_TAKE','ATTENDANCE_MANAGEMENT'],['TEACHER']],
  homework:['homework.view',['HOMEWORK','COMMUNICATION_HOMEWORK'],['PARENT','STUDENT']],
  timetable:['timetable.view',['TIMETABLE'],['TEACHER','PARENT','STUDENT']],
  notices:['noticeboard.view',['DIGITAL_NOTICE_BOARD']],
  marks_entry:['exams.marks.entry',['EXAMS_MANAGEMENT']],planning:['planning.view',['ACADEMIC_PLANNING']],
  hostel:['hostel.view',['HOSTEL']],transport:['transport.view',['TRANSPORT_MANAGEMENT']],
  library:['library.manage',['LIBRARY_MANAGEMENT']],school_store:['store.view',['SCHOOL_STORE']]
};
export function changeScopes(role:string,permissions:string[],disabled:Set<string>){
  return Object.keys(policies).filter(name=>{
    const [permission,features,roles]=policies[name];
    return (roles?roles.includes(role):name==='notices'||!['PARENT','STUDENT'].includes(role)) &&
      (permissions.includes(permission)||name==='transport'&&permissions.includes('transport.manage')) &&
      !features.some(code=>disabled.has(code));
  });
}

export function changeMessage(row:queue.Delivery):Message{
  if(!Object.hasOwn(policies,row.scope))throw Error('Unsupported mobile scope');
  return {token:row.token,data:{gg_sync:'changes-v1',
    gg_refresh:refreshHint(row.scope,row.institution,row.profile,row.generation)},
    android:{priority:'normal',ttl:3600000},
    apns:{headers:{'apns-push-type':'background','apns-priority':'5',
      'apns-expiration':String(Math.floor(Date.now()/1000)+3600)},
      payload:{aps:{contentAvailable:true}}}};
}

let nextCleanup=0;
export async function processChanges(){
  if(Date.now()>=nextCleanup){
    await queue.prune();
    nextCleanup=Date.now()+3600000;
  }
  if(!env.FIREBASE_PUSH)return 0;
  const server=mode==='worker'?workerCode:'LOCAL';
  const expanded=await queue.expand(server);
  const rows=await queue.claim(server);
  if(!rows.length)return expanded;
  let success=rows.map(()=>false);
  try{
    const {getApps,initializeApp}=await import('firebase-admin/app');
    const {getMessaging}=await import('firebase-admin/messaging');
    const result=await getMessaging(getApps()[0]??initializeApp()).sendEach(rows.map(changeMessage));
    success=result.responses.map(r=>r.success);
    if(result.failureCount)console.warn('mobile_change_failed',{count:result.failureCount});
  }finally{
    await queue.settle(rows,success);
  }
  return Math.max(rows.length,expanded);
}
