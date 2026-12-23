import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {Context} from '../repositories/interventions.js';
import * as repo from '../repositories/early-support.js';
import {audit} from '../repositories/planning.js';
import {roster} from '../repositories/portfolio.js';
import {enrollment} from '../repositories/lms.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {plusDays} from './schedule-rules.js';
import {resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';

type Class=Omit<Context,'student'>;
const observation=z.object({student:z.string().uuid(),day:z.string().date(),
  area:z.enum(['Participation','Collaboration','Self-regulation']),outcome:z.enum(['Independent','Needs support'])});
const rules={
  Attendance:{minimum:5,target:85,goal:'Discuss barriers to attending class and agree on a return and catch-up routine.'},
  Homework:{minimum:3,target:75,goal:'Check for offline submissions and access barriers. Agree on a weekly homework routine.'},
  Exams:{minimum:1,target:60,goal:'Review the marked paper and practise the weakest skill in a guided lesson.'},
  Assessments:{minimum:2,target:60,goal:'Review recent assessment errors and schedule a short practice and reassessment.'},
  Behaviour:{minimum:3,target:70,goal:'Discuss classroom routines privately and agree on one observable participation goal.'}
};
export function signal(source:repo.Source,rows:repo.Evidence[]){
  const recent=rows.find(x=>x.recent&&x.source===source),prior=rows.find(x=>!x.recent&&x.source===source);
  const {minimum,target,goal}=rules[source];
  const change=recent&&prior&&prior.total>=minimum&&recent.total>=minimum?recent.score-prior.score:null;
  const limited=!recent||recent.total<minimum;
  const repeated=source!=='Behaviour'||!!recent&&Math.round((100-recent.score)*recent.total/100)>=2;
  const reason=limited||!repeated?'':recent.score<target?'Below '+target+'%':change!==null&&change<=-15?'Down '+(-change)+' points':'';
  return {source,score:recent?.score??null,total:recent?.total??0,previous:prior?.score??null,previousTotal:prior?.total??0,
    minimum,reason,goal:reason?goal:null,target:reason?Math.max(target,prior?.score??0):null};
}

export async function earlySupport(c:Client,s:Class,a:Actor,body:unknown,observe:boolean,today:string,year:{start:string;end:string}){
  const end=today<year.end?today:year.end;
  const split=plusDays(end,-27),from=[plusDays(end,-55),year.start].sort()[1];
  if(observe){
    const p=observation.parse(body);
    if(p.day<from||p.day>end)throw new SetupConflict('Choose a date within the displayed review period.');
    if(!await enrollment(c,s,p.student,true))throw new AccessDenied('Choose an enrolled student.');
    const id=await repo.observe(c,{...s,student:p.student},a.profileId,p);
    await audit(c,s,a,'observe',id);
    return {id};
  }
  const permitted=async(code:string)=>{
    if(a.disabledFeatures.has(code))return false;
    const flag=await resolveFeatureFlag({featureCode:code,institutionId:s.institutionId,campusId:s.campusId});
    return flag.isEnabled||(code==='ATTENDANCE_MANAGEMENT'&&flag.source==='NONE');
  };
  const has=(permission:string)=>a.permissions.includes(permission);
  const sources:repo.Source[]=[];
  if((has('attendance.manage')||has('attendance.view'))&&await permitted('ATTENDANCE_MANAGEMENT')&&await permitted('ATTENDANCE_REVIEW'))sources.push('Attendance');
  if(has('exams.report')&&await permitted('EXAMS_MANAGEMENT'))sources.push('Exams');
  if(has('lms.view')&&has('lms.report.view')&&await permitted('LMS'))sources.push('Assessments');
  if(has('homework.manage')&&await permitted('HOMEWORK'))sources.push('Homework');
  sources.push('Behaviour');
  const students:{id:string;name:string}[]=await roster(c,s);
  const rows=await repo.evidence(c,s,students.map(x=>x.id),sources,from,end,split);
  const grouped=new Map<string,repo.Evidence[]>();
  for(const row of rows){
    const list=grouped.get(row.student)??[];
    list.push(row);grouped.set(row.student,list);
  }
  const active=new Map((await repo.active(c,s)).map(x=>[x.student,x.plans]));
  const reviews=students.map(({id,name})=>{
    const signals=sources.map(source=>signal(source,grouped.get(id)??[]));
    return {id,name,signals,open:active.get(id)??0,count:signals.filter(x=>x.reason).length};
  }).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  await audit(c,s,a,'early_support',s.section);
  return {reviews,from,end,split,sources};
}
