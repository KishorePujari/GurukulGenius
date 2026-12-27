import {z} from 'zod';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {lock} from '../repositories/enrollment.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {absent,effective,working,outsideHours,type Schedule,type Lesson} from './schedule-rules.js';
import type {Client} from '../repositories/people-import.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/planning.js';
import {interventionActions,interventions,parentActions} from './interventions.js';
import {earlySupport} from './early-support.js';
import {studentSupport} from './student-support.js';
import {counsellors} from '../repositories/student-support.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const actions=z.enum(['schools','wards','options','list','unit','publish','remove','lesson','complete','cancel','miss','recover','checkpoint','risk','observe','supportBoard','supportCase','coordinate','balance',...interventionActions]);
const identity=z.object({id:uuid,version:z.number().int().positive()});
const title=z.string().trim().min(1).max(120),note=z.string().trim().min(1).max(1500);
const unit=z.object({title,objective:note,due:z.string().date(),target:z.number().int().min(1).max(500)});
const lesson=z.object({unit:uuid,teacher:uuid,day:z.string().date(),period:z.number().int().min(1).max(20),topic:title,activity:note});
const recovery=lesson.pick({teacher:true,day:true,period:true,activity:true});
const checkpoint=z.object({assessed:z.number().int().min(1).max(5000),support:z.number().int().min(0),note})
  .refine(x=>x.support<=x.assessed,'Support count cannot exceed the number assessed.');
function deny():never{throw new AccessDenied('Academic planning unavailable for this assignment.');}
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new SetupConflict(message);}
export function rights(a:Actor){
  if(!a.permissions.includes('planning.view')||a.disabledFeatures.has('ACADEMIC_PLANNING'))deny();
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const manage=!family&&a.roleCode!=='TEACHER'&&a.permissions.includes('planning.manage');
  const teach=a.roleCode==='TEACHER'&&a.permissions.includes('planning.teach');
  return {family,manage,teach};
}
export function coverage(rows:{target:number;done:number;published:boolean}[]){
  const live=rows.filter(r=>r.published);
  const target=live.reduce((n,r)=>n+r.target,0);
  const covered=live.reduce((n,r)=>n+Math.min(r.target,r.done),0);
  return {covered,target,percent:target?Math.floor(covered*100/target):0};
}
export async function academicScope(c:Client,s:school.Scope,a:Actor,body:unknown,child:string|undefined,write:boolean,includeCover=true){
  const year=await school.load(c,s);
  const schedule:Schedule|null=year.published;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const refs=await school.references(c,s);
  const personal=await school.personal(c,s,a,child);
  const teacher=a.roleCode==='TEACHER';
  const assignments=[...refs.assignments];
  const slots=new Map<string,Lesson>();
  for(const slot of schedule?.slots||[]){
    if(slot.kind!=='Lesson')continue;
    slots.set(slot.id,slot);
    assignments.push({section:slot.section,subject:slot.subject,teacher:slot.teacher});
  }
  const regular=assignments.length;
  if(includeCover)for(const sub of schedule?.cover||[]){
    const slot=slots.get(sub.slot);
    if(slot)assignments.push({section:slot.section,subject:slot.subject,teacher:sub.teacher});
  }
  const staff=refs.teachers.filter(t=>!teacher||personal.staff.has(t.id));
  const staffIds=new Set(staff.map(t=>t.id));
  const mine=assignments.filter(m=>staffIds.has(m.teacher));
  const sections=refs.sections.filter(r=>child?personal.sections.has(r.id):!teacher||mine.some(m=>m.section===r.id));
  const selection=(write?z.object({section:uuid,subject:uuid}):z.object({section:uuid.optional(),subject:uuid.optional()})).parse(body);
  const section=selection.section||sections[0]?.id;
  const selected=sections.find(r=>r.id===section);
  if(section&&!selected)deny();
  const mapped=refs.subjects.filter(r=>r.course===selected?.course);
  const subjects=selected?[...new Map((mapped.length?mapped:refs.subjects)
    .filter(r=>!teacher||mine.some(m=>m.section===section&&m.subject===r.id)).map(r=>[r.id,r])).values()]:[];
  const subject=selection.subject||subjects[0]?.id;
  if(subject&&!subjects.some(r=>r.id===subject))deny();
  const assigned=assignments.slice(0,regular).some(m=>m.section===section&&m.subject===subject&&staffIds.has(m.teacher));
  return {year,schedule,today,personal,teacher,slots,staff,mine,sections,subjects,section,subject,assigned};
}

export async function execute(c:Client,s:school.Scope,a:Actor,action:z.infer<typeof actions>,body:unknown){
  const x=rights(a);
  if(['supportBoard','supportCase','coordinate','balance'].includes(action))return studentSupport(c,s,a,x.manage,action,body);
  const early=action==='risk'||action==='observe';
  if(early&&!x.manage&&!x.teach)deny();
  const child=x.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if(child&&!(await school.wards(s.institutionId,a,c)).some(w=>w.studentId===child&&w.campusId===s.campusId))deny();
  const intervention=interventionActions.some(k=>k===action);
  const write=action!=='list'&&action!=='interventions'&&action!=='risk';
  if(write){
    if(parentActions.some(op=>op===action)){
      if(a.roleCode!=='PARENT'||!child)deny();
    }else if(!(x.manage||x.teach&&(intervention||early||['lesson','complete','cancel','miss','recover','checkpoint'].includes(action))))deny();
    await lock(c,s);
  }
  const {year,schedule,today,personal,assigned,slots,staff,mine,sections,subjects,section,subject}=await academicScope(c,s,a,body,child,write||intervention||early);
  const canSupport=x.manage||x.family||x.teach&&assigned;
  if((intervention||early)&&!canSupport)deny();
  const canCoordinate=action==='list'&&!x.family&&(x.manage||(await counsellors(c,s,a.profileId)).length>0);
  const base={sections,subjects,access:{...x,canSupport,canCoordinate},today,start:year.start,end:year.end,section,subject};
  if(!section||!subject)return base;
  const ctx={institutionId:s.institutionId,campusId:s.campusId,yearId:s.yearId,section,subject};
  if(early)return earlySupport(c,ctx,a,body,action==='observe',today,year);
  const teachers=staff.filter(t=>mine.some(m=>m.section===section&&m.subject===subject&&m.teacher===t.id));
  const pattern=[...slots.values()].filter(slot=>slot.section===section);
  if(intervention)return interventions(c,ctx,a,action,body,child,today,year.end,verifySlot);
  if(!write){
    const units=await repo.units(c,ctx,x.manage);
    const ids=x.manage?null:staff.map(t=>t.id);
    const internal=x.manage||x.teach;
    const progress=internal?await repo.progress(c,s,ids,today):[];
    if(internal){
      const planned=new Set(progress.map(t=>t.id)),assigned=new Set(mine.map(m=>m.teacher));
      for(const t of staff)if(assigned.has(t.id)&&!planned.has(t.id))
        progress.push({...t,total:0,completed:0,overdue:0,latest:null});
    }
    return {...base,units,coverage:coverage(units),teachers:internal?teachers:[],
      periods:internal?pattern.filter(slot=>slot.subject===subject)
        .map(slot=>({day:slot.day,period:slot.period,start:slot.start})):[],
      lessons:internal?await repo.lessons(c,ctx,ids):[],
      progress};
  }
  function inYear(day:string){check(day>=year.start&&day<=year.end,'Choose a date within the academic year.');}
  async function verifySlot(p:{teacher:string;day:string;period:number}){
    if(!teachers.some(t=>t.id===p.teacher))deny();
    inYear(p.day);
    const {leave}=await school.availability(c,s,false);
    check(!leave.some(a=>a.teacher===p.teacher&&a.from<=p.day&&a.to>=p.day),'Teacher on approved leave.');
    if(!schedule)return;
    check(working(schedule,p.day,section),'Not a working day on the published calendar.');
    if(!pattern?.length)return;
    const slot=effective(schedule,p.day).find(v=>v.kind==='Lesson'&&v.section===section&&v.period===p.period);
    check(slot?.kind==='Lesson'&&slot.subject===subject&&slot.teacher===p.teacher,
      'Check subject, teacher, period and substitutions in the published timetable.');
    check(!absent([...schedule.unavailable,...outsideHours(schedule,p.day)],slot,p.day),'Teacher unavailable for this period.');
  }
  let id:string|undefined;
  if(action==='unit'){
    const p=unit.parse(body);
    inYear(p.due);
    const prior=z.object({id:uuid.optional()}).parse(body).id?identity.parse(body):undefined;
    id=await repo.saveUnit(c,ctx,p,prior?.id,prior?.version);
  }else if(action==='publish'||action==='remove'){
    const p=identity.parse(body);
    id=await repo.draft(c,ctx,p.id,p.version,action==='publish');
  }else if(action==='lesson'){
    const p=lesson.parse(body);
    await verifySlot(p);
    id=await repo.plan(c,ctx,p);
  }else{
    const p=identity.parse(body);
    const row=await repo.currentLesson(c,ctx,p.id,p.version);
    check(row,'Lesson changed. Refresh first.');
    if(!x.manage&&!personal.staff.has(row.teacher))deny();
    id=p.id;
    if(action==='recover'){
      const replacement=recovery.parse(body);
      check(row.state==='Cancelled'&&!row.recovery_of&&row.day<=today,'Select an original missed or cancelled lesson.');
      check(replacement.day>=today&&(replacement.day>row.day||replacement.day===row.day&&replacement.period>row.period),
        'Choose a later period today or a future date.');
      await verifySlot(replacement);
      id=await repo.plan(c,ctx,{...replacement,unit:row.unit,topic:row.topic},p.id);
      await repo.revise(c,ctx,p.id);
    }else if(action==='checkpoint'){
      check(row.state==='Completed','Record teaching before checking learning.');
      await repo.checkpoint(c,ctx,a,p.id,checkpoint.parse(body));
    }else{
      check(row.state==='Planned','Lesson changed. Refresh first.');
      if(action==='complete'){
        check(row.day<=today,'Future lessons cannot be completed.');
        await verifySlot(row);
        await repo.finish(c,ctx,p.id,z.object({reflection:note}).parse(body).reflection);
      }else if(action==='miss'){
        check(row.day<=today,'Future lessons cannot be marked missed.');
        await repo.finish(c,ctx,p.id,undefined,z.object({reason:note}).parse(body).reason);
      }else if(action==='cancel')await repo.finish(c,ctx,p.id);
      else deny();
    }
  }
  check(id,'Record changed or not published. Refresh first.');
  await repo.audit(c,ctx,a,action,id);
  return {id};
}
export async function planning(token:string,raw:string,body:unknown,receipt?:Receipt){
  const action=actions.parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const campus=!target||action==='options'||action==='wards'?undefined:z.object({campusId:uuid}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campus,
    attendanceScope:action==='risk'?['ATTENDANCE_REVIEW']:undefined,
    linkedStudentCampus:target?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if(!auth.ok)deny();
  const a=auth.access,x=rights(a);
  if(!target)return {schools:await school.schools(a),family:x.family};
  if(action==='wards')return {wards:await school.wards(target,a)};
  const student=x.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if(student&&!(await school.wards(target,a)).some(w=>w.studentId===student&&(!campus||w.campusId===campus)))deny();
  const options=await school.options(target,a,student);
  if(!campus)return {campuses:options.campuses,years:options.years};
  const s={institutionId:target,campusId:campus};
  if(!options.campuses.some((c:{id:string})=>c.id===campus)||
    !(await resolveFeatureFlag({...s,featureCode:'ACADEMIC_PLANNING'})).isEnabled)deny();
  const {yearId}=z.object({yearId:uuid}).parse(body);
  return workflowTransaction(receipt,a,c=>execute(c,{...s,yearId},a,action,body));
}
