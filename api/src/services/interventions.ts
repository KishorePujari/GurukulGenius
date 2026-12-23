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

import * as home from '../repositories/parent-engagement.js';
import {plusDays} from './schedule-rules.js';
export const parentActions=['acknowledge','practiceDone','parentFeedback'] as const;
export const interventionActions=['interventions','intervene','remedial','review','cancelRemedial','resolve',
  'homePractice','withdrawPractice','contacted',...parentActions] as const;
const uuid=z.string().uuid().toLowerCase(),percent=z.number().int().min(0).max(100);
const text=z.string().trim().min(1).max(1000);
const create=z.object({topic:text.max(120),goal:text,baseline:percent,target:percent,due:z.string().date()});
const slot=z.object({teacher:uuid,period:z.number().int().min(1).max(20),day:z.string().date(),activity:text});
const review=z.object({score:percent,feedback:text,lesson:uuid.optional()});
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new SetupConflict(message);}

export async function notify(c:Client,s:repo.Context,exclude?:Set<string>,meeting=false){
  const code='LEARNING_SUPPORT',role='PARENT';
  const rules=await policy(c,s,code,role);
  if(!rules)return 0;
  const recipients=(await audience(c,s,[s.student],'learning')).filter(p=>{
    if(exclude?.has(p.id))return false;
    const prefs=new Map<string,boolean>();
    if(p.preference!==null)prefs.set(code,p.preference);
    return resolvePreference(rules.catalog,{roleCode:role,institutionId:s.institutionId},
      rules.defaults,rules.policies,rules.flags,prefs).enabled;
  });
  if(recipients.length)await enqueue(c,s,recipients.map(p=>p.id),meeting?'Appointment offered':exclude?'Learning plan reminder':'Learning plan updated',
    meeting?'Open Learning > Parent meetings to review the invitation.':exclude?'Check pending items in Academic Planning > Interventions.':'Open Academic Planning and select Interventions to review the latest update.',
    {role,code,sender:'Academic Planning',deepLink:meeting?'lms.html':'academic_planning.html',priority:'HIGH'});
  return recipients.length;
}

export async function interventions(c:Client,ctx:Omit<repo.Context,'student'>,a:Actor,action:string,body:unknown,
  child:string|undefined,today:string,end:string,verify:(p:{teacher:string;day:string;period:number})=>Promise<void>){
  const read=action==='interventions';
  const requested=z.object({student:uuid.optional()}).parse(body).student;
  const parent=a.roleCode==='PARENT',respond=parentActions.some(k=>k===action);
  if((respond&&(!parent||!child))||(child&&((!read&&!respond)||(requested&&requested!==child))))throw new AccessDenied('Only the selected student is available.');
  const student=child||requested;
  if(!student&&read){
    const list=(await roster(c,ctx)).map(({id,name}:{id:string;name:string})=>({id,name}));
    const ids=list.map((r:{id:string})=>r.id);
    const parents=await audience(c,ctx,ids,'learning',true);
    await audit(c,ctx,a,'engagement_read',ctx.section);
    return {roster:list,monitoring:await home.monitoring(c,ctx,ids,parents,today)};
  }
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
    const history=await home.history(c,s,key,parent?a.profileId:null,a.roleCode==='STUDENT');
    return {plans:plans.map(p=>({...p,...history.get(p.id)})),gaps,parent};
  }
  let id:string;
  if(action==='intervene'){
    const p=create.parse(body);
    check(p.target>p.baseline,'Set a target above the baseline.');
    check(p.due>=today&&p.due<=end,'Choose a review date from today through year end.');
    id=await repo.create(c,s,a.profileId,key,p);
    await home.record(c,s,id,a.profileId,key,'request',undefined,plusDays(today,1));
  }else{
    const change=z.object({id:uuid,version:z.number().int().positive()}).parse(body);
    id=change.id;
    const [plan]=await repo.plans(c,s,key,id);
    check(plan&&!plan.closed&&plan.version===change.version,'Plan changed or closed. Refresh first.');
    if(action==='contacted'){
      const parents=await audience(c,s,[student],'learning',true);
      const metrics=await home.monitoring(c,s,[student],parents,today);
      check(metrics.some(m=>m.plan===id&&m.pending)&&await home.contact(c,s,id,a.profileId),'No outstanding follow-up. Refresh first.');
    }else if(action==='acknowledge'){
      check(await home.record(c,s,id,a.profileId,key,'ack'),'Already acknowledged.');
    }else if(action==='parentFeedback'){
      await home.record(c,s,id,a.profileId,key,'feedback',z.object({feedback:text}).parse(body).feedback);
    }else if(action==='homePractice'){
      const p=z.object({instructions:text,due:z.string().date()}).parse(body);
      check(p.due>=today&&p.due<=end,'Choose a practice deadline from today through year end.');
      await home.record(c,s,id,a.profileId,key,'practice',p.instructions,p.due);
    }else if(action==='practiceDone'||action==='withdrawPractice'){
      const {task}=z.object({task:uuid}).parse(body);
      check(await home.finish(c,s,id,task,a.profileId,action==='withdrawPractice'),'Choose a pending practice task.');
    }else if(action==='remedial'){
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
      check(await home.close(c,s,id),'Complete or withdraw pending home practice first.');
    }else throw new AccessDenied('Invalid plan action.');
    check(await repo.advance(c,s,id,plan.version,action==='resolve'),action==='resolve'?
      'Settle pending follow-ups and escalations in Student Support before closing.':'Plan changed. Refresh first.');
  }
  await audit(c,ctx,a,action,id);
  return {id,notified:respond||action==='contacted'?0:await notify(c,s)};
}
