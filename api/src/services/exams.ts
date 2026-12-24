import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {SetupConflict} from '../repositories/onboarding.js';
import type { Client } from '../repositories/people-import.js';
import * as repo from '../repositories/exams.js';
import * as school from '../repositories/timetable.js';
import { definition,marks,result,validateCalendar,validateMarks,type Cycle } from './exam-rules.js';
import { AccessDenied } from './timetable.js';
import { resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor } from './tenant-access-service.js';
import { sendCommunicationMessage } from './notifications-service.js';

const uuid=z.string().uuid();
const permissions={view:'exams.view',entry:'exams.marks.entry',manage:'exams.manage',report:'exams.report'};
const base=z.object({mode:z.enum(['view','entry','manage','report']).default('view'),studentId:uuid.optional()});
const institution=base.extend({institutionId:uuid});
const command=institution.extend({
  campusId:uuid,yearId:uuid,id:uuid.optional(),version:z.number().int().nonnegative().optional(),
  paper:z.number().int().min(0).optional(),notify:z.boolean().default(false),
  reason:z.string().trim().min(3).max(400).optional(),values:marks.optional(),definition:definition.optional(),
  remarks:z.record(uuid,z.string().trim().max(240)).optional(),wholeSection:z.boolean().optional()
});
export type Command=z.infer<typeof command>;
const actions=z.enum(['schools','wards','options','list','detail','export','configure','schedule','roster','draft','submit','approve','request','accept','reject','publish']);
type Action=z.infer<typeof actions>;
const changes=['configure','schedule','roster','draft','submit','approve','request','accept','reject','publish'];
const family=(a:Actor)=>['PARENT','STUDENT'].includes(a.roleCode);
function deny():never { throw new AccessDenied('Exam access denied for this profile or assignment.'); }
function check(ok:unknown,message:string):asserts ok { if (!ok) throw new SetupConflict(message); }

export function authorize(a:Actor,mode:Command['mode'],action:Action) {
  if (a.disabledFeatures.has('EXAMS_MANAGEMENT')||!a.permissions.includes(permissions[mode])) deny();
  if (family(a)&&mode!=='view') deny();
  if (['draft','submit'].includes(action)&&!a.permissions.includes(permissions.entry)) deny();
  if (action==='export'&&!a.permissions.includes('exams.export')) deny();
  if (changes.includes(action)&&mode!=='manage'&&!(mode==='entry'&&['draft','submit','request'].includes(action))) deny();
}

async function build(c:Client,s:Command,year:{start:string;end:string;published:Parameters<typeof validateCalendar>[2]},old?:Cycle) {
  const input=s.definition;
  check(input&&(!old||old.state==='Draft'),'Only draft exams can be configured.');
  const refs=await school.references(c,s);
  const section=refs.sections.find(x=>x.id===input.section);
  check(section,'Select an active section.');
  const mapped=refs.subjects.filter(x=>x.course===section.course);
  const papers=input.papers.map(p=>{
    const subject=(mapped.length?mapped:refs.subjects).find(x=>x.id===p.subject);
    const teacher=refs.teachers.find(x=>x.id===p.teacher);
    const assigned=refs.assignments.filter(x=>x.section===input.section&&x.subject===p.subject);
    check(subject&&teacher&&(!assigned.length||assigned.some(x=>x.teacher===p.teacher)),'Select a valid subject and assigned evaluator.');
    return {...p,subjectName:subject.name,teacherName:teacher.name,status:'Draft' as const,marks:{}};
  });
  const id=old?.id||randomUUID();
  const {leave}=await school.availability(c,s,false);
  validateCalendar(input,year,year.published,await repo.bookings(c,s,id),leave);
  return {...input,id,sectionName:section.name,version:old?.version||0,state:'Draft' as const,papers,students:[],results:{}};
}

export async function execute(c:Client,a:Actor,s:Command,action:Action,offline=false) {
  authorize(a,s.mode,action);
  const manage=s.mode==='manage',entry=s.mode==='entry',report=s.mode==='report';
  const write=changes.includes(action);
  const year=await school.load(c,s,write);
  const person=await school.personal(c,s,a,s.studentId);
  const own=(teacher:string)=>person.staff.has(teacher);
  const restricted=entry?!a.permissions.includes('exams.manage')||a.roleCode==='TEACHER':
    !manage&&!report&&a.roleCode==='TEACHER';
  const visible=(item:{state:string;section:string;teachers:string[]})=>manage||(
    item.state!=='Draft'&&(!report||item.state==='Published')&&
    (!family(a)||(s.studentId&&person.sections.has(item.section)))&&(!restricted||item.teachers.some(own)));
  if (action==='list') {
    const items=(await repo.list(c,s)).filter(visible).map(({teachers,...x})=>x);
    return {items,refs:manage?await school.references(c,s):undefined,canExport:a.permissions.includes('exams.export'),
      canEnter:a.permissions.includes(permissions.entry)};
  }
  const old=s.id?await repo.get(c,s,s.id):undefined;
  if (old&&!visible({...old,teachers:old.papers.map(p=>p.teacher)})) deny();
  if (write) check((old?.version??0)===s.version,'Exam changed. Refresh before saving.');
  if (action==='configure') {
    const exam=await build(c,s,year,old);
    await repo.persist(c,s,a,exam,action);
    return {id:exam.id};
  }
  check(old,'Select an exam.');
  const e=old;
  if (!write) {
    if (action==='export'&&s.version!==undefined) check(e.version===s.version,'Results changed. Refresh before printing.');
    if (manage&&action==='detail') {
      const roster=e.state==='Scheduled'?await repo.roster(c,s,e.section):[];
      const ids=new Set(e.students.map(x=>x.id));
      const current=new Set(roster.map(x=>x.id));
      return {exam:e,additional:roster.filter(x=>!ids.has(x.id)).length,
        departed:e.state==='Scheduled'?e.students.filter(x=>!current.has(x.id)):[]};
    }
    const papers=e.papers.flatMap((p,index)=>{
      if (restricted&&!own(p.teacher)) return [];
      const {marks:values,status,request,...schedule}=p;
      return [{...schedule,index,...(entry?{marks:values,status,request}:{})}];
    });
    const summary={id:e.id,version:e.version,name:e.name,sectionName:e.sectionName,type:e.type,term:e.term,state:e.state,papers,
      publishedAt:e.state==='Published'?e.publishedAt:undefined,scale:e.scale};
    if (entry) {
      if (action==='export') deny();
      return {exam:{...summary,students:e.students}};
    }
    if (report) {
      if (action==='export') deny();
      const cards=Object.values(e.results);
      const stats=(nums:number[])=>({count:nums.length,average:nums.length?Math.round(nums.reduce((x,y)=>x+y,0)*100/nums.length)/100:null});
      return {exam:summary,analytics:{
        ...stats(cards.flatMap(r=>r.percentage===null?[]:[r.percentage])),
        passed:cards.filter(r=>r.status==='Pass').length,exempt:cards.filter(r=>r.status==='Exempt').length,
        papers:e.papers.map((p,i)=>({name:p.subjectName+' / '+p.component,
          ...stats(cards.flatMap(r=>r.rows[i].value==='Exempt'?[]:[Number(r.rows[i].value)||0])),max:p.max,
          failed:cards.filter(r=>r.rows[i].status==='Fail').length}))}};
    }
    const makeCard=(student:Cycle['students'][number])=>{
      const frozen=e.results[student.id];
      check(frozen,'Published result unavailable.');
      return {name:student.name,admission:student.admission,remark:e.remarks?.[student.id],...frozen};
    };
    if (action==='export'&&s.wholeSection) {
      if (!manage||s.studentId||e.state!=='Published') deny();
      await repo.recordExport(c,s,a,e);
      return {exam:summary,cards:e.students.map(makeCard)};
    }
    const student=e.students.find(x=>x.id===s.studentId);
    const card=student&&e.state==='Published'&&(family(a)||manage)?makeCard(student):undefined;
    if (action==='export') {
      if (!card) deny();
      await repo.recordExport(c,s,a,e,s.studentId);
    }
    return {exam:summary,card};
  }
  const reason=s.reason;
  if (action==='schedule') {
    check(e.state==='Draft','Already scheduled.');
    const refreshed=await build(c,{...s,definition:e},year,e);
    e.sectionName=refreshed.sectionName;
    e.papers=refreshed.papers;
    e.students=await repo.roster(c,s,e.section);
    check(e.students.length,'No current students in this section.');
    e.state='Scheduled';
  } else if (action==='roster') {
    check(e.state==='Scheduled'&&!e.papers.some(p=>p.request),'Resolve pending corrections first.');
    const current=await repo.roster(c,s,e.section);
    const ids=new Set(e.students.map(x=>x.id));
    const remaining=new Set(current.map(x=>x.id));
    const departed=e.students.filter(x=>!remaining.has(x.id));
    check(current.length,'No current students in this section.');
    check(departed.length||current.some(x=>!ids.has(x.id)),'Roster already up to date.');
    check(!departed.length||s.reason,'Give a reason before removing students from this exam.');
    e.students=current;
    for (const student of departed) {
      for (const p of e.papers) delete p.marks[student.id];
      if (e.remarks) delete e.remarks[student.id];
    }
    for (const p of e.papers) p.status='Draft';
  } else if (action==='publish') {
    check(e.state==='Scheduled'&&e.papers.every(p=>p.status==='Approved'&&!p.request),'Approve every paper and resolve corrections before publishing.');
    const current=new Set((await repo.roster(c,s,e.section)).map(x=>x.id));
    check(current.size===e.students.length&&e.students.every(x=>current.has(x.id)),'Roster changed; check student enrolment before publishing.');
    check(Object.keys(s.remarks||{}).every(id=>current.has(id)),'Remarks must belong to this section.');
    if (s.remarks) e.remarks=s.remarks;
    e.publishedAt=new Date().toISOString();
    for (const p of e.papers) validateMarks(e,p,p.marks,true);
    e.results=Object.fromEntries(e.students.map(x=>[x.id,result(e,x.id)]));
    e.state='Published';
  } else {
    const p=e.papers[s.paper??-1];
    check(p&&e.state!=='Draft','Select a scheduled paper.');
    if (entry&&restricted&&!own(p.teacher)) deny();
    if (action==='request') {
      check(p.status!=='Draft'&&!p.request&&s.reason&&s.values&&Object.keys(s.values).length===1,'Select one submitted mark and give a reason.');
      validateMarks(e,p,s.values,false);
      const [student,value]=Object.entries(s.values)[0];
      check(p.marks[student]!==value,'Enter a different mark.');
      p.request={student,value,by:a.accountId,reason:s.reason};
    } else if (action==='accept'||action==='reject') {
      check(p.request&&s.reason,'Give a review reason.');
      if (p.request.by===a.accountId) deny();
      if (action==='accept') {
        p.marks[p.request.student]=p.request.value;
        p.status='Submitted';
        e.state='Scheduled';
        delete e.publishedAt;
        e.results={};
      }
      delete p.request;
    } else {
      check(e.state==='Scheduled'&&!p.request,'This paper is locked.');
      if (action==='approve') {
        check(p.status==='Submitted','Submit marks first.');
        p.status='Approved';
      } else {
        check(p.status==='Draft'&&s.values,'This paper is locked.');
        validateMarks(e,p,s.values,action==='submit');
        if(offline)check(Object.keys(p.marks).every(id=>Object.hasOwn(s.values!,id)),'Review existing marks online.');
        p.marks=s.values;
        if (action==='submit') p.status='Submitted';
      }
    }
  }
  await repo.persist(c,s,a,e,action,reason);
  return {id:e.id,targets:action==='publish'&&s.notify?await repo.recipients(c,s,e):undefined};
}

export async function exams(token:string,raw:string,body:unknown,receipt?:Receipt) {
  const action=actions.parse(raw);
  const b=base.parse(body);
  const target=action==='schools'?undefined:institution.parse(body).institutionId;
  const s=['schools','wards','options'].includes(action)?undefined:command.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,
    linkedStudentCampus:target&&b.mode==='view'?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if (!auth.ok) deny();
  const a=auth.access;
  authorize(a,b.mode,action);
  if (!target) return {schools:await school.schools(a)};
  if (family(a)) {
    const wards=await school.wards(target,a);
    if (action==='wards') return {wards};
    if (!wards.some(x=>x.studentId===b.studentId)) deny();
  } else if (action==='wards') return {wards:[]};
  const opts=await school.options(target,a,b.studentId);
  if (!s) return opts;
  if (!opts.campuses.some((x:{id:string})=>x.id===s.campusId)||!opts.years.some((x:{id:string})=>x.id===s.yearId)||
      !(await resolveFeatureFlag({featureCode:'EXAMS_MANAGEMENT',institutionId:target,campusId:s.campusId})).isEnabled) deny();
  if (changes.includes(action)&&(await school.schools(a)).some((x:{id:string;code:string})=>x.id===target&&x.code===env.DEMO_INSTITUTION_CODE))
    throw new AccessDenied('Demo exams are read-only.');
  const {targets,...out}=await workflowTransaction(receipt,a,c=>execute(c,a,s,action,!!receipt));
  if (!targets) return out;
  let notification='No notification queued. Check linked profiles and communication permissions.';
  if (targets.length&&a.tenantId===target) {
    try {
      const sent=await sendCommunicationMessage({token,campusId:s.campusId,targetProfileIds:targets,
        notificationCode:'EXAM_ALERT',title:'Results published',body:'Open Exams & Results to view the report card.',
        metaJson:{deepLink:'exams_dashboard.html'}},'publication');
      if (sent.ok) notification='Queued for '+sent.recipientCount+' recipients.';
    } catch { console.warn('exam_notification_failed'); }
  }
  return {...out,notification};
}
