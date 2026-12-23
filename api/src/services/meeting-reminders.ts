import type {Client} from '../repositories/people-import.js';
import {transaction} from '../repositories/onboarding.js';
import * as jobs from '../repositories/meeting-jobs.js';
import {enrollment} from '../repositories/lms.js';
import {wards} from '../repositories/timetable.js';
import {recipient} from '../repositories/executive-reporting.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {resolveFeatureFlag,resolveProfileAccess} from './tenant-access-service.js';
import {communicationActions} from './feature-policy.js';
import {academicScope} from './planning.js';

const hour=3600000,code='PTM_REMINDER';
type Job=jobs.Job;
export function timeline(j:Job){
  const events:string[]=[],future:number[]=[];
  const clock=+j.now;
  if(j.state==='Booked'){
    const remaining=+j.starts-clock;
    if(remaining>24*hour)future.push(+j.starts-24*hour);
    else if(remaining>hour){
      events.push('day');
      future.push(+j.starts-hour);
    }else if(remaining>0)events.push('hour');
    const review=+j.ends+hour/2;
    if(clock>=review)events.push('review');
    else future.push(review);
  }else if(j.summary){
    const plan=j.summary;
    plan.goals.forEach((g,i)=>{
      if(plan.history[i].some(h=>h.achieved))return;
      const due=Date.parse(g.due+'T08:00:00+05:30'),late=due+24*hour;
      if(clock>=late)events.push('late:'+i);
      else if(clock>=due){events.push('due:'+i);future.push(late);}
      else future.push(due);
    });
  }
  return {events:events.filter(e=>!j.milestones.includes(e)),next:future.length?new Date(Math.min(...future)):null};
}

async function participant(c:Client,j:Job,parent:boolean,resolve:typeof resolveProfileAccess){
  const account=parent?j.parent:j.host,role=parent?'PARENT':'TEACHER';
  const linked=async(a:Parameters<typeof wards>[1])=>(await wards(j.institutionId,a,c))
    .some(w=>w.studentId===j.student&&w.campusId===j.campusId);
  for(const {id} of await jobs.profiles(c,j,account)){
    const p=await recipient(c,{institutionId:j.institutionId,profileId:id},code);
    if(!p||p.roleCode!==role)continue;
    const auth=await resolve({targetInstitutionId:j.institutionId,targetCampusId:j.campusId,linkedStudentCampus:linked},
      {accountId:account,activeProfile:p});
    if(!auth.ok)continue;
    const a=auth.access;
    if(a.roleCode!==role||a.disabledFeatures.has('LMS')||!a.permissions.includes('lms.view')||
      !a.permissions.includes(parent?'lms.ptm.book':'lms.ptm.manage')||
      (j.plan&&(a.disabledFeatures.has('ACADEMIC_PLANNING')||!a.permissions.includes('planning.view'))))continue;
    if(parent){
      if(!await linked(a))continue;
    }else{
      if(!a.allowedCampusIds.includes(j.campusId))continue;
      const {mine}=await academicScope(c,j,a,j,undefined,true,false);
      if(!mine.some(m=>m.teacher===j.teacher&&m.section===j.section&&m.subject===j.subject))continue;
    }
    const rules=await policy(c,j,code,role);
    const enabled=communicationActions(a.permissions,a.disabledFeatures).inbox&&rules&&resolvePreference(rules.catalog,
      {roleCode:role,institutionId:j.institutionId},rules.defaults,rules.policies,rules.flags,
      p.preference==null?new Map():new Map([[code,p.preference]])).enabled;
    return {id,role,enabled};
  }
}

export async function deliverMeeting(c:Client,j:Job,resolve=resolveProfileAccess){
  if(!await enrollment(c,j,j.student,false))return jobs.advance(c,j,null,['inactive']);
  if(j.state==='Completed')j.summary=await jobs.commitments(c,j);
  const work=timeline(j);
  if(!j.missed&&!work.events.length)return jobs.advance(c,j,work.next,[]);
  const host=await participant(c,j,false,resolve),parent=await participant(c,j,true,resolve);
  if(j.missed){
    if(!host||!parent)return jobs.advance(c,j,new Date(+j.now+24*hour),[]);
    const offer=await jobs.replace(c,j);
    work.next=offer.next;
    if(offer.offered)work.events.push('replacement');
    else if(!j.milestones.includes('waiting')&&offer.next)work.events.push('waiting');
  }
  const events=work.events;
  for(const person of [host,parent]){
    if(!person?.enabled)continue;
    const teacher=person.role==='TEACHER';
    const messages=new Set<string>();
    for(const e of events){
      if(e==='review'&&teacher)messages.add('Please record the meeting outcome.');
      if(e==='day'||e==='hour')messages.add('You have an upcoming appointment.');
      if(e.startsWith('due:'))messages.add('A commitment is due today.');
      if(e.startsWith('late:')&&teacher)messages.add('An overdue commitment needs your review.');
      if(e==='replacement')messages.add(teacher?'A replacement time has been offered.':'Please confirm the new appointment time.');
      if(e==='waiting')messages.add(teacher?'Please offer a suitable replacement slot.':'A replacement time is pending.');
    }
    if(messages.size)await enqueue(c,j,[person.id],'Parent meetings',[...messages,'Open Learning > Parent meetings.'].join(' '),
      {role:person.role,code,sender:'Learning',deepLink:'lms.html',priority:'NORMAL'});
  }
  await jobs.advance(c,j,work.next,events);
}

export async function processMeetings(limit:number){
  let count=0;
  while(count<limit){
    const handled=await transaction(async c=>{
      const j=await jobs.claim(c);
      if(!j)return false;
      await c.query('SAVEPOINT meeting_delivery');
      try{
        const enabled=async(featureCode:string)=>(await resolveFeatureFlag({institutionId:j.institutionId,campusId:j.campusId,featureCode})).isEnabled;
        if(await enabled('LMS')&&(!j.plan||await enabled('ACADEMIC_PLANNING')))await deliverMeeting(c,j);
        else await jobs.advance(c,j,new Date(+j.now+hour),[]);
      }catch(e){
        await c.query('ROLLBACK TO SAVEPOINT meeting_delivery');
        await jobs.advance(c,j,new Date(+j.now+hour/2),[]);
        console.error('meeting_delivery_failed',{code:(e as {code?:string}).code});
      }
      return true;
    });
    if(!handled)break;
    count++;
  }
  return count;
}
