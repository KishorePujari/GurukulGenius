import {env} from '../config.js';
import type {Client} from '../repositories/people-import.js';
import {transaction} from '../repositories/onboarding.js';
import * as jobs from '../repositories/support-jobs.js';
import {recipient} from '../repositories/executive-reporting.js';
import {policy,enqueue,audience} from '../repositories/transport-alerts.js';
import {references,load} from '../repositories/timetable.js';
import {counsellors} from '../repositories/student-support.js';
import {resolvePreference} from './notifications-service.js';
import {resolveFeatureFlag,resolveProfileAccess} from './tenant-access-service.js';
import {communicationActions} from './feature-policy.js';
import {plusDays} from './schedule-rules.js';

export function milestone(j:jobs.Job){
  const day=j.due;
  const stage=!day?null:j.today>day?'overdue':j.today===day?'today':
    plusDays(j.today,1)===day?'tomorrow':'assigned';
  const next=!day||stage==='overdue'?null:plusDays(day,stage==='assigned'?-1:stage==='tomorrow'?0:1);
  const escalate=stage==='overdue'&&j.last!=='overdue'&&!j.escalated;
  return {stage,next,escalate,remind:!!j.owner&&!!stage&&j.last!==stage,management:escalate||j.escalated&&!j.notified};
}

export async function notifySupport(c:Client,j:jobs.Job,management:boolean,stage:string|null,
  resolve:typeof resolveProfileAccess=resolveProfileAccess,teachers?:Set<string>){
  const code=teachers?'HOME_FOLLOWUP':management?'SUPPORT_ESCALATION':'SUPPORT_FOLLOWUP';
  const body=teachers?'Review outstanding family actions.':management?'A student support case requires management review.':
    stage==='assigned'?'A support follow-up has been scheduled for you.':
    stage==='overdue'?'A support follow-up is overdue.':'A support follow-up is due '+stage+'.';
  let sent=0;
  const ids=new Set<string>();
  for(const owner of teachers??[management?null:j.owner]){
    for(const {id} of await jobs.profiles(c,j,owner))ids.add(id);
  }
  for(const id of ids){
    const p=await recipient(c,{institutionId:j.institutionId,profileId:id},code);
    if(!p||['STUDENT','PARENT'].includes(p.roleCode))continue;
    const auth=await resolve({targetInstitutionId:j.institutionId,targetCampusId:j.campusId},
      {accountId:p.accountId,activeProfile:p});
    if(!auth.ok)continue;
    const a=auth.access;
    if(!a.allowedCampusIds.includes(j.campusId)||a.disabledFeatures.has('ACADEMIC_PLANNING')||
      !a.permissions.includes('planning.view')||!communicationActions(a.permissions,a.disabledFeatures).inbox)continue;
    if(teachers?(a.roleCode!=='TEACHER'||!a.permissions.includes('planning.teach')):
      management?(a.roleCode==='TEACHER'||!a.permissions.includes('planning.manage')):
      !(await counsellors(c,j,id)).some(st=>st.id===j.owner))continue;
    const rule=await policy(c,j,code,p.roleCode);
    if(!rule||!resolvePreference(rule.catalog,{roleCode:p.roleCode,institutionId:j.institutionId},
      rule.defaults,rule.policies,rule.flags,p.preference==null?new Map():new Map([[code,p.preference]])).enabled)continue;
    await enqueue(c,j,[id],teachers?'Parent follow-up':management?'Support escalation':'Support follow-up',
      body+' Open Academic Planning > '+(teachers?'Interventions.':'Student Support.'),
      {role:p.roleCode,code,sender:'Student Support',deepLink:'academic_planning.html',priority:management?'HIGH':'NORMAL'});
    sent++;
  }
  return sent;
}

export async function deliverSupport(c:Client,j:jobs.Job,send=notifySupport){
  const m=milestone(j);
  if(m.escalate){
    if(env.STUDENT_PII_SECRET.trim().length<32)throw new Error('Student data protection unavailable.');
    await jobs.escalate(c,j,env.STUDENT_PII_SECRET);
  }
  if(m.remind)await send(c,j,false,m.stage);
  if(m.management)await send(c,j,true,m.stage);
  await jobs.complete(c,j,m.stage,m.next,m.management||j.notified);
}

import * as home from '../repositories/parent-engagement.js';
import {notify} from './interventions.js';

export async function deliverHome(c:Client,j:jobs.Job & import('../repositories/interventions.js').Context){
  const exclude=await home.reminders(c,j);
  return exclude?notify(c,j,exclude):0;
}

export async function deliverTeacher(c:Client,j:jobs.Job & import('../repositories/interventions.js').Context,
  resolve:typeof resolveProfileAccess=resolveProfileAccess){
  const parents=await audience(c,j,[j.student],'learning');
  if(!await home.flag(c,j,parents.map(p=>p.id)))return 0;
  const refs=await references(c,j),year=await load(c,j);
  const active=new Set(refs.teachers.map(t=>t.id));
  const teachers=new Set<string>();
  for(const row of [...refs.assignments,...(year.published?.slots||[]).filter((r:{kind:string})=>r.kind==='Lesson')]){
    if(row.section===j.section&&row.subject===j.subject&&active.has(row.teacher))teachers.add(row.teacher);
  }
  const sent=await notifySupport(c,j,false,null,resolve,teachers);
  await home.logFlag(c,j,sent);
  return sent;
}

export async function processSupport(limit:number,family:boolean|'teacher'=false){
  let count=0;
  while(count<limit){
    const handled=await transaction(async c=>{
      const j=await jobs.claim(c,undefined,family);
      if(!j)return false;
      const retry=()=>family==='teacher'?home.teacherRetry(c,j):family?home.retry(c,j):jobs.retry(c,j);
      await c.query('SAVEPOINT support_delivery');
      try{
        const flag=await resolveFeatureFlag({featureCode:'ACADEMIC_PLANNING',institutionId:j.institutionId,campusId:j.campusId});
        if(!flag.isEnabled)await retry();
        else if(family==='teacher')await deliverTeacher(c,j);
        else if(family)await deliverHome(c,j);
        else await deliverSupport(c,j);
      }catch(e){
        await c.query('ROLLBACK TO SAVEPOINT support_delivery');
        await retry();
        console.error('support_delivery_failed',{code:(e as {code?:string}).code});
      }
      return true;
    });
    if(!handled)break;
    count++;
  }
  return count;
}
