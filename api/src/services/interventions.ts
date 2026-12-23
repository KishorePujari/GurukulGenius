import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import * as repo from '../repositories/interventions.js';
import {roster} from '../repositories/portfolio.js';
import {enrollment,evidence} from '../repositories/lms.js';
import {audit} from '../repositories/planning.js';
import {policy,audience,enqueue} from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {mastery} from './learning-path.js';
import {resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {env} from '../config.js';

export const interventionActions=['interventions','intervene','remedial','review','cancelRemedial','resolve'] as const;
const uuid=z.string().uuid().toLowerCase(),percent=z.number().int().min(0).max(100);
const text=z.string().trim().min(1).max(1000);
const create=z.object({topic:text.max(120),goal:text,baseline:percent,target:percent,due:z.string().date()});
const slot=z.object({teacher:uuid,period:z.number().int().min(1).max(20),day:z.string().date(),activity:text});
const review=z.object({score:percent,feedback:text,lesson:uuid.optional()});
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new SetupConflict(message);}

async function notify(c:Client,s:repo.Context){
  const code='LEARNING_SUPPORT',role='PARENT';
  const rules=await policy(c,s,code,role);
  if(!rules)return 0;
  const recipients=(await audience(c,s,[s.student],'learning')).filter(p=>{
    const prefs=new Map<string,boolean>();
    if(p.preference!==null)prefs.set(code,p.preference);
    return resolvePreference(rules.catalog,{roleCode:role,institutionId:s.institutionId},
      rules.defaults,rules.policies,rules.flags,prefs).enabled;
  });
  if(recipients.length)await enqueue(c,s,recipients.map(p=>p.id),'Learning plan updated',
    'Open Academic Planning and select Interventions to review the latest update.',
    {role,code,sender:'Academic Planning',deepLink:'academic_planning.html',priority:'HIGH'});
  return recipients.length;
}

export async function interventions(c:Client,ctx:Omit<repo.Context,'student'>,a:Actor,action:string,body:unknown,
  child:string|undefined,today:string,end:string,verify:(p:{teacher:string;day:string;period:number})=>Promise<void>){
  const read=action==='interventions';
  const requested=z.object({student:uuid.optional()}).parse(body).student;
  if(child&&(!read||requested&&requested!==child))throw new AccessDenied('Only the selected student is available.');
  const student=child||requested;
  if(!student&&read)return {roster:(await roster(c,ctx)).map(({id,name}:{id:string;name:string})=>({id,name}))};
  if(!student||!await enrollment(c,ctx,student,!read))throw new AccessDenied('Choose a currently enrolled student.');
  const s={...ctx,student},key=env.STUDENT_PII_SECRET;
  check(key.trim().length>=32,'Configure student data protection before using interventions.');
  if(read){
    const reports=!child&&a.permissions.includes('lms.view')&&a.permissions.includes('lms.report.view')&&
      !a.disabledFeatures.has('LMS')&&(await resolveFeatureFlag({institutionId:s.institutionId,campusId:s.campusId,featureCode:'LMS'})).isEnabled;
    const gaps=reports?mastery(await evidence(c,s,student)).filter(x=>x.level!=='Mastered')
      .map(({topic,percent,total,level})=>({topic,percent,total,level})):[];
    const plans=await repo.plans(c,s,key);
    await audit(c,ctx,a,'interventions_read',student);
    return {plans,gaps};
  }
  let id:string;
  if(action==='intervene'){
    const p=create.parse(body);
    check(p.target>p.baseline,'Set a target above the baseline.');
    check(p.due>=today&&p.due<=end,'Choose a review date from today through year end.');
    id=await repo.create(c,s,a.profileId,key,p);
  }else{
    const change=z.object({id:uuid,version:z.number().int().positive()}).parse(body);
    id=change.id;
    const [plan]=await repo.plans(c,s,key,id);
    check(plan&&!plan.closed&&plan.version===change.version,'Plan changed or closed. Refresh first.');
    if(action==='remedial'){
      const p=slot.parse(body);
      check(p.day>=today,'Choose today or a later school day.');
      await verify(p);
      check(await repo.schedule(c,s,id,key,p),'Teacher or section already booked for another lesson.');
    }else if(action==='review'||action==='cancelRemedial'){
      const p=action==='review'?review.parse(body):null;
      const lesson=p?p.lesson:z.object({lesson:uuid}).parse(body).lesson;
      if(lesson){
        const session=plan.lessons.find(l=>l.id===lesson&&l.state==='Planned');
        check(session,'Choose a scheduled lesson.');
        if(p){
          check(session.day<=today,'Future lessons cannot be completed.');
          await verify(session);
        }
        check(await repo.finish(c,s,id,lesson,!p),'Lesson changed. Refresh first.');
      }
      if(p)await repo.review(c,s,id,key,a.profileId,plan.version,p);
    }else if(action==='resolve'){
      check(plan.reviews.length&&plan.reviews[0].score>=plan.details.target,'Latest check must meet the improvement target.');
      check(!plan.lessons.some(l=>l.state==='Planned'),'Complete or cancel pending sessions first.');
    }else throw new AccessDenied('Invalid plan action.');
    check(await repo.advance(c,s,id,plan.version,action==='resolve'),action==='resolve'?
      'Settle pending follow-ups and escalations in Student Support before closing.':'Plan changed. Refresh first.');
  }
  await audit(c,ctx,a,action,id);
  return {id,notified:await notify(c,s)};
}
