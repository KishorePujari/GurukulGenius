import type {Client} from '../repositories/people-import.js';
import {transaction} from '../repositories/onboarding.js';
import * as jobs from '../repositories/library-reminders.js';
import {members,queue} from '../repositories/library.js';
import {wards} from '../repositories/timetable.js';
import {recipient} from '../repositories/executive-reporting.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {communicationActions} from './feature-policy.js';
import {resolveProfileAccess} from './tenant-access-service.js';
import {resolvePreference} from './notifications-service.js';
import {enabled} from './giving.js';

const code='LIBRARY_REMINDER';
export function milestone(late:number){
  if(late<0)return {stage:'Tomorrow',next:0,message:'A library loan is due tomorrow.'};
  if(!late)return {stage:'Today',next:1,message:'A library loan is due today.'};
  const week=Math.floor(late/7);
  return {stage:'Overdue '+week,next:(week+1)*7,message:'A library loan is overdue. Please arrange its return.'};
}
export async function notify(c:Client,j:jobs.Job,message:string,resolve=resolveProfileAccess){
  for(const {id} of await jobs.profiles(c,j)){
    const p=await recipient(c,{institutionId:j.institutionId,profileId:id},code);
    if(!p)continue;
    const family=['STUDENT','PARENT'].includes(p.roleCode);
    if(family!==(j.kind==='Student'))continue;
    const auth=await resolve({targetInstitutionId:j.institutionId,targetCampusId:j.campusId,
      linkedStudentCampus:async a=>(await wards(j.institutionId,a,c)).some(w=>w.studentId===j.borrower&&w.campusId===j.campusId)},
      {accountId:p.accountId,activeProfile:p});
    if(!auth.ok)continue;
    const a=auth.access;
    if(!a.permissions.includes('library.view')||a.disabledFeatures.has('LIBRARY_MANAGEMENT')||
      !communicationActions(a.permissions,a.disabledFeatures).inbox)continue;
    if(family){
      if(!(await wards(j.institutionId,a,c)).some(w=>w.studentId===j.borrower&&w.campusId===j.campusId))continue;
    }else if(!a.allowedCampusIds.includes(j.campusId)||!(await members(c,j,'',j,p.accountId)).length)continue;
    const rule=await policy(c,j,code,p.roleCode);
    if(!rule||!resolvePreference(rule.catalog,{roleCode:p.roleCode,institutionId:j.institutionId},
      rule.defaults,rule.policies,rule.flags,p.preference==null?new Map():new Map([[code,p.preference]])).enabled)continue;
    await enqueue(c,j,[id],'Library reminder',message+' Open Library for details.',
      {role:p.roleCode,code,sender:'Library',deepLink:'library.html',priority:'NORMAL'});
  }
}
export async function deliver(c:Client,j:jobs.Job,send=notify){
  if(!(await enabled(c,j.institutionId,'LIBRARY_MANAGEMENT'))(j.campusId))
    return jobs.schedule(c,j,j.stage,null,true);
  if(j.state==='Waiting'){
    const ready=(await queue(c,j,j.book))?.id===j.id&&await jobs.available(c,j);
    if(ready&&!j.stage)await send(c,j,'A reserved book is available for pickup.');
    return jobs.schedule(c,j,ready?'Ready':null,null);
  }
  const m=milestone(j.late);
  if(j.stage!==m.stage)await send(c,j,m.message);
  await jobs.schedule(c,j,m.stage,m.next);
}
export async function processLibrary(limit:number){
  let count=0;
  while(count<limit){
    const worked=await transaction(async c=>{
      const j=await jobs.claim(c);
      if(!j)return false;
      await c.query('SAVEPOINT library_job');
      try{await deliver(c,j);}
      catch(e){
        await c.query('ROLLBACK TO SAVEPOINT library_job');
        await jobs.schedule(c,j,j.stage,null,true);
        console.error('library_job_failed',{code:(e as {code?:string}).code});
      }
      return true;
    });
    if(!worked)break;
    count++;
  }
  return count;
}
