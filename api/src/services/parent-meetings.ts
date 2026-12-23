import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import {env} from '../config.js';
import {AccessDenied} from './timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {audit,enrollment} from '../repositories/lms.js';
import * as repo from '../repositories/parent-meetings.js';

import {monitoring} from '../repositories/parent-engagement.js';
import {audience} from '../repositories/transport-alerts.js';
import {notify} from './interventions.js';
export const actions=['meetings','scheduleMeeting','bookMeeting','cancelMeeting','finishMeeting','updateGoal','agreeMeeting','missMeeting'] as const;
export function participant(a:Actor){
  if(a.roleCode==='PARENT'&&a.permissions.includes('lms.ptm.book'))return 'Parent';
  if(a.roleCode==='TEACHER'&&a.permissions.includes('lms.ptm.manage'))return 'Teacher';
  return null;
}
const text=z.string().trim().min(1);
export const slot=z.object({starts:z.string().datetime(),minutes:z.number().int().min(5).max(120),venue:text.max(160),plan:z.string().uuid().toLowerCase().optional()});
const goal=z.object({task:text.max(300),owner:z.enum(['Teacher','Parent','Student']),due:z.string().date(),
  baseline:text.max(150),target:text.max(150)});
export const summary=z.object({feedback:text.max(1200),notes:text.max(2000),goals:z.array(goal).max(5)});
const update=z.object({index:z.number().int().min(0).max(4),note:text.max(500),achieved:z.boolean()});
type Progress={note:string;by:string;at:string;achieved:boolean};
type Plan=z.infer<typeof summary>&{history:Progress[][]};
const day=(d:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(d);
function deny():never{throw new AccessDenied('Meeting not available to this participant.');}
function requireState(ok:unknown,message='Meeting changed. Refresh and try again.'):asserts ok{
  if(!ok)throw new SetupConflict(message);
}

export async function meetings(c:Client,s:repo.Group,a:Actor,action:string,body:unknown,child:string|undefined,
  teachers:string[],year:{start:string;end:string},planning=false){
  const role=participant(a),account=a.accountId,key=env.STUDENT_PII_SECRET;
  if(!role||!teachers.length||(role==='Parent')!==!!child)deny();
  requireState(key.trim().length>=32,'Configure student data protection before using meetings.');
  async function requests(plan?:string){
    if(!planning||child)return [];
    const rows=await repo.requests(c,s,key,plan);
    if(!rows.length)return [];
    const ids=[...new Set(rows.map(r=>r.student))],today=day(new Date());
    const parents=await audience(c,s,ids,'learning',true);
    const flags=new Map((await monitoring(c,s,ids,parents,today)).map(m=>[m.plan,m.flagged]));
    return rows.flatMap(r=>{
      const flagged=flags.get(r.id);
      const reason=flagged&&(!r.last||flagged>r.last)?'Family follow-up':
        r.due<today&&(!r.last||day(r.last)<r.due)?'Review overdue':null;
      return reason?[{id:r.id,name:r.name,topic:r.topic,reason}]:[];
    });
  }
  if(action==='meetings'){
    const rows=await repo.list(c,s,account,child,teachers,key,planning);
    await audit(c,s,a,action,child??a.profileId);
    return {meetings:rows,requests:await requests()};
  }
  async function saved(id:string){
    await audit(c,s,a,action,id);
    return {id};
  }
  if(action==='scheduleMeeting'){
    if(role!=='Teacher')deny();
    const p=slot.parse(body),starts=new Date(p.starts),ends=new Date(starts.getTime()+p.minutes*60000);
    requireState(day(starts)>=year.start&&day(ends)<=year.end,'Select a time inside the academic year.');
    await repo.calendarLock(c,s,account,teachers[0]);
    let invited:string|undefined;
    if(p.plan){
      if(!planning)deny();
      invited=await repo.lockPlan(c,s,p.plan);
      requireState(invited&&(await requests(p.plan)).length,'Request resolved or already scheduled. Refresh first.');
    }
    const id=await repo.schedule(c,s,account,teachers[0],starts,ends,p.venue,p.plan,invited);
    requireState(id,'Choose a future time that does not overlap another meeting.');
    if(invited)await notify(c,{...s,student:invited},undefined,true);
    return saved(id);
  }
  const {id,revision}=z.object({id:z.string().uuid(),revision:z.number().int().nonnegative()}).parse(body);
  if(action==='bookMeeting'){
    if(!child)deny();
    await repo.calendarLock(c,s,account,child);
  }
  const row=await repo.lock(c,s,id,key);
  if(!row||!teachers.includes(row.teacher))deny();
  if(row.plan&&(!planning||(child&&row.invited!==child)))deny();
  if(child){
    if(action!=='bookMeeting'&&(row.parent!==account||row.student!==child))deny();
  }else if(row.host!==account)deny();
  requireState(row.revision===revision);
  if(action==='bookMeeting'&&child){
    if(row.plan)requireState(await repo.lockPlan(c,s,row.plan)===child,'Plan closed.');
    requireState(row.state==='Open'&&await repo.book(c,s,id,account,child),
      'Slot unavailable or an appointment overlaps for you or your child.');
    if(row.replaces)await repo.replacementClock(c,s,row.replaces,false);
  }else if(action==='cancelMeeting'){
    requireState(['Open','Booked'].includes(row.state)&&await repo.cancel(c,s,id,!!child&&!row.replaces),
      'Only upcoming meetings can be cancelled.');
    if(row.replaces)await repo.replacementClock(c,s,row.replaces,true);
  }else{
    if(!row.student||!await enrollment(c,s,row.student,false))deny();
    if(action==='missMeeting'){
      if(child)deny();
      requireState(row.state==='Booked'&&row.ended,'Confirm a missed appointment only after it ends.');
      await repo.missed(c,s,id);
    }else if(action==='finishMeeting'){
      if(child)deny();
      requireState(row.state==='Booked'&&row.started,'Record feedback once the booked meeting starts.');
      const plan=summary.parse(body);
      requireState(!row.plan||plan.goals.length,'Record at least one improvement commitment.');
      requireState(plan.goals.every(g=>g.due>=day(row.starts)),'Action dates cannot precede the meeting.');
      await repo.save(c,s,id,{...plan,history:plan.goals.map(()=>[])},key);
    }else if(action==='agreeMeeting'){
      if(!child||!row.plan)deny();
      requireState(row.state==='Completed'&&!row.agreed_at);
      await repo.agree(c,s,id);
    }else if(action==='updateGoal'){
      const p=update.parse(body);
      if(child&&p.achieved)deny();
      requireState(!p.achieved||!row.plan||row.agreed_at,'Parent agreement is required first.');
      requireState(row.state==='Completed');
      const plan:Plan=row.summary;
      const history=plan.history[p.index];
      requireState(history&&!history.some(h=>h.achieved),'This action is unavailable or already achieved.');
      history.push({by:role,at:new Date().toISOString(),note:p.note,achieved:p.achieved});
      await repo.save(c,s,id,plan,key);
    }else deny();
  }
  return saved(id);
}
