import {z} from 'zod';
import {env} from '../config.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {audit,enrollment} from '../repositories/lms.js';
import * as repo from '../repositories/events.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import type {Client} from '../repositories/people-import.js';

export const actions=['events','eventDraft','eventPublish','eventCancel','eventRegister','eventWithdraw',
  'eventDecline','eventRoster','eventResult'] as const;
const text=z.string().trim().min(1);
export const draft=z.object({
  title:text.max(140),venue:text.max(160),description:text.max(1200),
  kind:z.enum(['Competition','Sports','Cultural','Activity']),day:z.string().date(),
  time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),deadline:z.string().date(),
  capacity:z.number().int().min(1).max(100000),consent:z.boolean()
}).refine(p=>p.deadline<=p.day,'Registration must close on or before the event date.');
export type EventInput=z.infer<typeof draft>;
export const outcome=z.object({student:z.string().uuid(),attended:z.boolean(),award:z.string().trim().max(140).default('')})
  .refine(p=>p.attended||!p.award,'Only participants can receive awards.');
export function rights(a:Actor){
  if(!a.permissions.includes('lms.events.view'))return null;
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  return {manage:!family&&a.permissions.includes('lms.events.manage'),
    register:family&&a.permissions.includes('lms.events.register'),parent:a.roleCode==='PARENT'};
}
function deny():never{throw new AccessDenied('Event unavailable for this profile.');}
function check(ok:unknown,message='Event changed. Refresh and try again.'):asserts ok{
  if(!ok)throw new SetupConflict(message);
}
export async function execute(c:Client,s:repo.Group,a:Actor,action:string,body:unknown,child:string|undefined,
  subjects:string[],year:{start:string;end:string},today:string){
  const x=rights(a);
  if(!x)deny();
  if(action==='events'){
    const {month}=z.object({month:z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/)}).parse(body);
    return {events:await repo.calendar(c,s,subjects,month,child,x.manage),today};
  }
  const familyAction=['eventRegister','eventDecline','eventWithdraw'].includes(action);
  if(familyAction?!x.register||!child:!x.manage)deny();
  async function saved(id:string){
    await audit(c,s,a,action,id);
    return {id};
  }
  if(action==='eventDraft'){
    const p=draft.parse(body);
    check(p.day>=year.start&&p.day<=year.end&&p.deadline>=today,'Use a future event within this academic year.');
    return saved(await repo.create(c,s,a.profileId,p));
  }
  const {id}=z.object({id:z.string().uuid()}).parse(body);
  // Lock the event before counting seats or checking the registration revision.
  const event=await repo.lock(c,s,id);
  if(!event)deny();
  if(action==='eventPublish'||action==='eventCancel'){
    const publish=action==='eventPublish';
    check(publish?event.state==='Draft'&&!event.started&&event.deadline>=today:
      event.state==='Published'&&!event.started,'Only current drafts can be published and upcoming events cancelled.');
    await repo.state(c,s,id,publish?'Published':'Cancelled');
    return saved(id);
  }
  if(event.state!=='Published')deny();
  if(action==='eventRoster'){
    await audit(c,s,a,action,id);
    return {roster:await repo.registrations(c,s,id)};
  }
  const {revision}=z.object({revision:z.number().int().nonnegative()}).parse(body);
  const result=action==='eventResult'?outcome.parse(body):undefined;
  const student=result?.student??child;
  if(!student||!await enrollment(c,s,student,false))deny();
  const [row]=await repo.registrations(c,s,id,student);
  check(revision===(row?.revision??0),'Registration changed. Refresh before continuing.');
  if(result){
    check(event.started&&row?.status==='Registered'&&(!event.consent||row.consent_at),
      'Record results for confirmed participants after the start time.');
    check(env.STUDENT_PII_SECRET.trim().length>=32,'Configure student data protection before recording results.');
    const entries=[];
    if(result.attended){
      entries.push({category:'Extracurricular',title:event.title,occurred:event.day,description:'Participated in '+event.kind+' at '+event.venue+'.'});
      if(result.award)entries.push({category:'Achievement',title:result.award,occurred:event.day,description:event.title});
    }
    await repo.result(c,s,id,student,result.attended,result.award,a.profileId,entries);
    return saved(id);
  }
  check(!event.started,'The event has started.');
  const status=row?.status;
  let next:string;
  if(action==='eventWithdraw'){
    if(event.consent&&!x.parent&&status!=='Pending')deny();
    check(status==='Registered'||status==='Pending');
    next='Withdrawn';
  }else if(action==='eventDecline'){
    if(!x.parent||!event.consent)deny();
    check(status!=='Declined'&&status!=='Registered');
    next='Declined';
  }else{
    check(today<=event.deadline,'Registration has closed.');
    check(status!=='Registered'&&!(status==='Pending'&&!x.parent));
    if(!x.parent&&event.consent&&(status==='Declined'||status==='Withdrawn'))deny();
    if(event.consent&&x.parent)z.object({consent:z.literal(true)}).parse(body);
    check(await repo.count(c,s,id)<event.capacity,'No places remaining.');
    next=event.consent&&!x.parent?'Pending':'Registered';
  }
  await repo.register(c,s,id,student,next,a.profileId,event.consent&&next==='Registered');
  return saved(id);
}
