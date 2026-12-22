import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import {env} from '../config.js';
import {AccessDenied} from './timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {audit,enrollment} from '../repositories/lms.js';
import * as repo from '../repositories/parent-meetings.js';

export const actions=['meetings','scheduleMeeting','bookMeeting','cancelMeeting','finishMeeting','updateGoal'] as const;
export function participant(a:Actor){
  if(a.roleCode==='PARENT'&&a.permissions.includes('lms.ptm.book'))return 'Parent';
  if(a.roleCode==='TEACHER'&&a.permissions.includes('lms.ptm.manage'))return 'Teacher';
  return null;
}
const text=z.string().trim().min(1);
export const slot=z.object({starts:z.string().datetime(),minutes:z.number().int().min(5).max(120),venue:text.max(160)});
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
  teachers:string[],year:{start:string;end:string}){
  const role=participant(a),account=a.accountId,key=env.STUDENT_PII_SECRET;
  if(!role||!teachers.length||(role==='Parent')!==!!child)deny();
  requireState(key.trim().length>=32,'Configure student data protection before using meetings.');
  if(action==='meetings'){
    const rows=await repo.list(c,s,account,child,teachers,key);
    await audit(c,s,a,action,child??a.profileId);
    return {meetings:rows};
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
    const id=await repo.schedule(c,s,account,teachers[0],starts,ends,p.venue);
    requireState(id,'Choose a future time that does not overlap another meeting.');
    return saved(id);
  }
  const {id,revision}=z.object({id:z.string().uuid(),revision:z.number().int().nonnegative()}).parse(body);
  if(action==='bookMeeting'){
    if(!child)deny();
    await repo.calendarLock(c,s,account,child);
  }
  const row=await repo.lock(c,s,id,key);
  if(!row||!teachers.includes(row.teacher))deny();
  if(child){
    if(action!=='bookMeeting'&&(row.parent!==account||row.student!==child))deny();
  }else if(row.host!==account)deny();
  requireState(row.revision===revision);
  if(action==='bookMeeting'&&child){
    requireState(row.state==='Open'&&await repo.book(c,s,id,account,child),
      'Slot unavailable or an appointment overlaps for you or your child.');
  }else if(action==='cancelMeeting'){
    requireState(['Open','Booked'].includes(row.state)&&await repo.cancel(c,s,id,!!child),
      'Only upcoming meetings can be cancelled.');
  }else{
    if(!row.student||!await enrollment(c,s,row.student,false))deny();
    if(action==='finishMeeting'){
      if(child)deny();
      requireState(row.state==='Booked'&&row.started,'Record feedback once the booked meeting starts.');
      const plan=summary.parse(body);
      requireState(plan.goals.every(g=>g.due>=day(row.starts)),'Action dates cannot precede the meeting.');
      await repo.save(c,s,id,{...plan,history:plan.goals.map(()=>[])},key);
    }else if(action==='updateGoal'){
      const p=update.parse(body);
      if(child&&p.achieved)deny();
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
