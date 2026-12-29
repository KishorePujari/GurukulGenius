import {createHash} from 'node:crypto';
import {firebaseMessaging} from './firebase-client.js';
import type {ProviderSendInput,ProviderSendResult} from './notification-providers-service.js';
import type {MulticastMessage} from 'firebase-admin/messaging';
import {mobileTokens,retireTokens} from '../repositories/push-devices.js';

export function refreshHint(scope:string,institution:string,profile:string,event:string){
  const digest=(s:string)=>createHash('sha256').update(s).digest('hex').slice(0,32);
  return [scope,digest([institution,profile].join(':')),digest(event)].join(':');
}

export function mobileMessage(input:ProviderSendInput,tokens:string[]):MulticastMessage {
  const payload=input.payloadJson??{};
  const kind=String(payload.threadType??'');
  const code=String(payload.notificationCode??'');
  const link=String(payload.deep_link??'');
  const data:Record<string,string>={
    title:'Gurukul Genius',body:'You have a new school update.',
    threadType:['HOMEWORK','CIRCULAR','ANNOUNCEMENT','SYSTEM','DIRECT'].includes(kind)?kind:'SYSTEM',
    deep_link:/^(academic_calendar|timetable|transport|circulars_feed|notice_board|homework_parent|fees_collections)\.html$/.test(link) ||
      /^homework_detail\.html\?id=[a-f0-9-]{36}$/i.test(link)?link:'notifications_communication.html'
  };
  if (/^[A-Z_]{1,60}$/.test(code)) data.notificationCode=code;
  if(code==='DIRECT_MESSAGE' && link==='notifications_communication.html?view=messages'){
    data.deep_link=link;
    data.body='You have a new school message.';
  }
  // Invalidation only. Never use client-provided paths or record IDs as sync commands.
  const scope=code==='HOMEWORK_POSTED' || kind==='HOMEWORK'?'homework':
    ['TIMETABLE_PUBLISHED','TIMETABLE_COVER'].includes(code)?'timetable':
    ['ATTENDANCE_REMINDER','ATTENDANCE_OVERDUE'].includes(code)?'roster':
    code==='NOTICE_PUBLISHED'?'notices':null;
  if(scope && input.recipient.profileId && input.notificationId){
    data.gg_refresh=refreshHint(scope,input.institutionId,input.recipient.profileId,input.notificationId);
  }
  for (const key of ['threadId','messageId']) {
    const value=String(payload[key]??'');
    if (/^[a-f0-9-]{36}$/i.test(value)) data[key]=value;
  }
  const seconds=code==='TRANSPORT_ALERT'?900:86400;
  return {
    tokens,data,
    // Android can display background chat alerts without starting the app process.
    android:{priority:'high',ttl:seconds*1000,
      ...(code==='DIRECT_MESSAGE' && data.deep_link===link && link.endsWith('?view=messages') && data.messageId
        ? {notification:{title:data.title,body:data.body,channelId:'gg_messages',tag:'gg.chat.'+data.messageId,
          priority:'high' as const,visibility:'private' as const,defaultSound:true}} : {})},
    apns:{headers:{'apns-push-type':'alert','apns-priority':'10',
      'apns-expiration':String(Math.floor(Date.now()/1000)+seconds)},
      payload:{aps:{alert:{title:data.title,body:data.body},sound:'default',
        ...(data.gg_refresh?{contentAvailable:true}:{})}}}
  };
}

export async function sendFirebase(input:ProviderSendInput):Promise<ProviderSendResult> {
  const fail=(errorCode:string):ProviderSendResult=>({ok:false,providerCode:'FCM',finalStatus:'FAILED',errorCode,errorMessage:errorCode});
  try {
    const profile=input.recipient.profileId;
    const tokens=[...new Set(input.recipient.deviceTokens??await mobileTokens(input.institutionId,profile))];
    if (!tokens.length) return fail('NO_MOBILE_DEVICES');
    const messaging=await firebaseMessaging();
    let accepted:string|undefined;
    for (let start=0;start<tokens.length;start+=500) {
      const batch=tokens.slice(start,start+500);
      const result=await messaging.sendEachForMulticast(mobileMessage(input,batch));
      const invalid:string[]=[];
      result.responses.forEach((response,i)=>{
        if (response.success) accepted??=response.messageId;
        else if (['messaging/registration-token-not-registered','messaging/invalid-registration-token']
          .includes(response.error?.code??'')) invalid.push(batch[i]);
      });
      if (invalid.length) await retireTokens(input.institutionId,profile,invalid);
      if (result.failureCount) console.warn('firebase_push_failed',{count:result.failureCount});
    }
    return accepted?{ok:true,providerCode:'FCM',providerMessageId:accepted,finalStatus:'SENT'}:fail('FCM_REJECTED');
  } catch {
    return fail('FCM_UNAVAILABLE');
  }
}
