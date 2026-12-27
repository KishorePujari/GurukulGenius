import { z } from 'zod';
import {isDeepStrictEqual} from 'node:util';
import {randomUUID,createHash} from 'node:crypto';
import {policySchema} from './teaching-policy.js';
import {generate,generatorSchema,validateTargets} from './timetable-generator.js';
import { db } from '../db.js';
import { transaction,SetupConflict } from '../repositories/onboarding.js';
import * as repo from '../repositories/timetable.js';
import { sendCommunicationMessage,resolvePreference } from './notifications-service.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {coverChanges,recommendCover} from './teacher-cover.js';
import { resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile } from './tenant-access-service.js';
import { scheduleSchema,checkPlan,publicationIssues,absent,effective,emptySchedule,plusDays,working,outsideHours,type Schedule } from './schedule-rules.js';

const uuid=z.string().uuid();
const common=z.object({institutionId:uuid,studentId:uuid.optional(),manage:z.boolean()});
const scope=common.extend({campusId:uuid,yearId:uuid});
const write=scope.extend({version:z.number().int().nonnegative(),plan:scheduleSchema,settings:generatorSchema.optional(),calendar:z.boolean().optional(),notify:z.boolean().default(false)}).strict();
type Write=z.infer<typeof write>;
export function allowed(actor:Pick<TenantAccessProfile,'permissions'|'disabledFeatures'>,manage:boolean) {
  return !actor.disabledFeatures.has('TIMETABLE') && actor.permissions.includes(manage?'timetable.manage':'timetable.view');
}

export function validateRefs(plan:Schedule,refs:Awaited<ReturnType<typeof repo.references>>) {
  const sections=new Set(refs.sections.map(s=>s.id));
  if(plan.events.some(e=>e.sections?.some(id=>!sections.has(id))))
    throw new SetupConflict('Choose sections from this campus and academic year.');
  const teachers=new Set(refs.teachers.map(t=>t.id));
  for (const item of [...plan.unavailable,...plan.cover]) {
    if (!teachers.has(item.teacher)) throw new SetupConflict('Select an active teacher at this campus.');
  }
  for (const lesson of plan.slots) {
    if (lesson.kind!=='Lesson') continue;
    const section=refs.sections.find(s=>s.id===lesson.section);
    if (!section || !teachers.has(lesson.teacher)) throw new SetupConflict('Section or teacher unavailable for this campus.');
    const mapped=refs.subjects.filter(s=>s.course===section.course);
    if (!(mapped.length?mapped:refs.subjects).some(s=>s.id===lesson.subject)) throw new SetupConflict('Subject not available for '+section.name+'.');
    const assigned=refs.assignments.filter(a=>a.section===lesson.section && a.subject===lesson.subject);
    if (assigned.length && !assigned.some(a=>a.teacher===lesson.teacher)) throw new SetupConflict('Choose an assigned subject teacher for '+section.name+'.');
  }
}

async function alertCover(client:Parameters<typeof repo.load>[0],s:repo.Scope,teachers:string[]){
  const code='TIMETABLE_COVER',role='TEACHER';
  if(!teachers.length)return;
  const rules=await policy(client,s,code,role);
  if(!rules)return;
  const profiles=(await repo.coverAudience(client,s,teachers)).filter(p=>{
    const prefs=new Map<string,boolean>();
    if(p.preference!==null)prefs.set(code,p.preference);
    return resolvePreference(rules.catalog,{roleCode:role,institutionId:s.institutionId},
      rules.defaults,rules.policies,rules.flags,prefs).enabled;
  });
  if(profiles.length)await enqueue(client,s,profiles.map(p=>p.id),'Teaching cover updated',
    'A substitution affecting your schedule has changed. Check My Timetable.',
    {role,code,sender:'Timetable',deepLink:'timetable.html',priority:'HIGH'});
}

function preserveHours(plan:Schedule,draft?:Schedule){
  if(plan.teachingHours&&!isDeepStrictEqual(plan.teachingHours,draft?.teachingHours??[]))
    throw new SetupConflict('Edit teaching hours in Staff Management. Refresh the timetable before continuing.');
  if(draft?.teachingHours)plan.teachingHours=draft.teachingHours;
}

export async function savePlan(client:Parameters<typeof repo.load>[0],actor:TenantAccessProfile,input:Write,publish:boolean) {
  const row=await repo.load(client,input,true);
  if (row.version!==input.version) throw new SetupConflict('Someone else changed this schedule. Refresh before editing.');
  const plan=input.plan;
  preserveHours(plan,row.draft);
  checkPlan(plan,row);
  const refs=await repo.references(client,input);
  validateRefs(plan,refs);
  if(input.settings)validateTargets(input.settings,refs);
  if (publish) {
    const {leave,others,rules}=await repo.availability(client,input);
    const issues=publicationIssues(plan,row,leave,others,rules);
    if (issues.length) throw new SetupConflict(issues.join(' '));
  }
  await repo.persist(client,input,actor,plan,publish,row.version+1,input.settings);
  if(publish)await alertCover(client,input,coverChanges(row.published,plan));
  return row.version+1;
}

export async function readPlan(s:repo.Scope,actor:TenantAccessProfile,manage:boolean,start:string,student?:string,client:Parameters<typeof repo.load>[0]=db) {
  const row=await repo.load(client,s);
  const refs=await repo.references(client,s);
  const {leave,others,rules}=await repo.availability(client,s,manage);
  const plan:Schedule=(manage?row.draft:row.published)??emptySchedule();
  if (manage) return {plan,version:row.version,publishedVersion:row.publishedVersion,refs,settings:row.settings,
    teacherLimits:Object.fromEntries(Array.from(rules??new Map(),([id,p])=>[id,{
      daily:p.daily,weekly:p.weekly,windows:p.windows,
      needsHours:p.visiting&&!p.windows.length&&!plan.teachingHours?.some(w=>w.teacher===id)
    }])),
    publishedSlots:row.published?.slots??[],issues:publicationIssues(plan,row,leave,others,rules),history:await repo.history(s,client)};
  const family=['STUDENT','PARENT'].includes(actor.roleCode);
  const personal=await repo.personal(client,s,actor,student);
  const sections=family?Array.from(personal.sections) as string[]:undefined;
  const all=!family && actor.roleCode!=='TEACHER' && (actor.permissions.includes('timetable.manage') ||
    ['PRINCIPAL','VICE_PRINCIPAL','CHAIRMAN_FOUNDER'].includes(actor.roleCode));
  const end=plusDays(start,6);
  const days=Array.from({length:7},(_,n)=>{
    const date=plusDays(start,n);
    const inYear=date>=row.start && date<=row.end;
    const away=[...leave,...plan.unavailable,...outsideHours(plan,date)];
    const slots=[];
    if (inYear) for (const slot of effective(plan,date,sections?.[0])) {
      if (slot.kind!=='Lesson') { slots.push(slot); continue; }
      if (!all && !(family?personal.sections.has(slot.section):personal.staff.has(slot.teacher))) continue;
      slots.push({kind:slot.kind,start:slot.start,end:slot.end,room:slot.room,period:slot.period,
        section:slot.section,teacherId:all?slot.teacher:undefined,sectionName:refs.sections.find(x=>x.id===slot.section)?.name,
        subject:refs.subjects.find(x=>x.id===slot.subject)?.name,teacher:refs.teachers.find(t=>t.id===slot.teacher)?.name,
        substitute:slot.substitute,unavailable:absent(away,slot,date)});
    }
    return {date,inYear,working:inYear && (sections?.length?sections.some(id=>working(plan,date,id)):working(plan,date)||slots.length>0),slots};
  });
  const homework=family && !actor.disabledFeatures.has('HOMEWORK') && actor.permissions.includes('homework.view') && personal.sections.size?
    await repo.homework(s,Array.from(personal.sections) as string[],personal.students,start,end,client):[];
  return {days,homework,workingDays:plan.days,events:visibleEvents(plan.events,sections),publishedVersion:row.publishedVersion,
    filters:all?{sections:refs.sections,teachers:refs.teachers}:undefined,
    canMark:!family && actor.permissions.includes('attendance.manage') && !actor.disabledFeatures.has('ATTENDANCE_TAKE')};
}

function visibleEvents(events:Schedule['events'],sections?:string[]){
  if(!sections)return events;
  return events.flatMap(e=>{
    if(!e.sections)return [e];
    const own=e.sections.filter(id=>sections.includes(id));
    return own.length?[{...e,sections:own}]:[];
  });
}
export async function syncCalendar(s:repo.Scope,since:number,client:Parameters<typeof repo.load>[0]=db,sections?:string[]) {
  const row=await repo.publishedCalendar(client,s,since);
  if (!row) return {mode:'reset',publishedVersion:null,workingDays:[],events:[]};
  const publishedVersion=row.version;
  if (since===publishedVersion) return {mode:'unchanged',publishedVersion};
  const events=visibleEvents(row.events??[],sections);
  const workingDays=row.days??[];
  if (!row.previous) return {mode:'reset',publishedVersion,workingDays,events};
  const previous=visibleEvents(row.previous,sections);
  const old=new Map(previous.map(e=>[e.id,e]));
  const ids=new Set(events.map(e=>e.id));
  if (old.size!==previous.length || ids.size!==events.length)
    return {mode:'reset',publishedVersion,workingDays,events};
  return {mode:'delta',publishedVersion,workingDays,
    events:events.filter(e=>JSON.stringify(old.get(e.id))!==JSON.stringify(e)),
    removed:previous.filter(e=>!ids.has(e.id)).map(e=>e.id)};
}

export async function timetable(token:string,action:string,body:unknown) {
  const mutation=['save','publish','generate','recommend','teacherHours'].includes(action);
  const base=action==='schools'?z.object({manage:z.boolean()}).parse(body):common.parse(body);
  const target='institutionId' in base?String(base.institutionId):undefined;
  const campusId=['schools','options','wards'].includes(action)?undefined:scope.omit({yearId:true}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campusId,
    linkedStudentCampus:['read','calendar'].includes(action) && !base.manage && target?
      async (profile,id)=>(await repo.wards(target,profile)).some(w=>w.campusId===id):undefined});
  if (!auth.ok) throw new AccessDenied(auth.error);
  const actor=auth.access;
  if (!allowed(actor,mutation||base.manage)) throw new AccessDenied('Timetable permission required.');
  if (!target) return {schools:await repo.schools(actor)};
  if (action==='wards') return {wards:await repo.wards(target,actor)};
  let student=common.parse(body).studentId;
  if (!student && ['PARENT','STUDENT'].includes(actor.roleCode)) {
    student=(await repo.wards(target,actor))[0]?.studentId;
    if (!student) throw new AccessDenied('No linked student found.');
  }
  const opts=await repo.options(target,actor,student);
  if (!campusId) return opts;
  if(action==='teacherHours'){
    const input=z.object({institutionId:uuid,campusId:uuid,manage:z.literal(true),teacher:uuid,
      change:z.object({version:z.number().int().nonnegative(),policy:policySchema,
        restrictions:z.array(z.object({yearId:uuid,version:z.number().int().positive(),
          windows:scheduleSchema.shape.teachingHours.unwrap().element.omit({teacher:true,id:true}).array().max(500)
        }).strict()).max(20).optional()
      }).strict().optional()}).strict().parse(body);
    if(['PARENT','STUDENT'].includes(actor.roleCode)||!opts.campuses.some((c:{id:string})=>c.id===campusId)||
      !(await resolveFeatureFlag({featureCode:'TIMETABLE',institutionId:target,campusId})).isEnabled)
      throw new AccessDenied('Campus unavailable.');
    return transaction(async client=>{
      if(input.change)await repo.saveHours(client,input,actor,input.teacher,input.change.version,input.change.policy);
      for(const change of input.change?.restrictions??[]){
        await repo.updateEmployeeWindows(client,{...input,yearId:change.yearId},actor,input.teacher,change.version,
          change.windows.map(w=>({...w,id:randomUUID(),teacher:input.teacher})));
      }
      const [teacher]=await repo.teachersAt(client,input,input.teacher);
      if(!teacher)throw new AccessDenied('Choose a teaching employee assigned to this campus.');
      return {teacher,restrictions:await repo.employeeWindows(client,input,input.teacher)};
    });
  }
  const s=scope.parse(body);
  if (!opts.campuses.some((c:{id:string})=>c.id===campusId) || !opts.years.some((y:{id:string})=>y.id===s.yearId) ||
      !(await resolveFeatureFlag({featureCode:'TIMETABLE',institutionId:target,campusId})).isEnabled)
    throw new AccessDenied('Timetable unavailable for this campus or year.');
  if (action==='calendar') {
    const {since,selection}=scope.extend({selection:z.string().max(64).optional(),manage:z.literal(false),since:z.number().int().min(0).max(2147483647).default(0)}).strict().parse(body);
    if(!['PARENT','STUDENT'].includes(actor.roleCode))return syncCalendar(s,since);
    const sections=Array.from((await repo.personal(db,s,actor,student)).sections).sort() as string[];
    const current=createHash('sha256').update(JSON.stringify([student,sections])).digest('hex');
    return {...await syncCalendar(s,selection===current?since:0,db,sections),selection:current};
  }
  if(action==='recommend'){
    const input=write.extend({manage:z.literal(true),from:z.string().date(),to:z.string().date()}).parse(body);
    const row=await repo.load(db,s);
    if(row.version!==input.version)throw new SetupConflict('Schedule changed. Refresh before recommending cover.');
    preserveHours(input.plan,row.draft);
    checkPlan(input.plan,row);
    const refs=await repo.references(db,s);
    validateRefs(input.plan,refs);
    return recommendCover(input.plan,row,refs,await repo.availability(db,s),input.from,input.to,row.settings??undefined);
  }
  if(action==='generate'){
    const input=write.extend({manage:z.literal(true),settings:generatorSchema}).parse(body);
    const row=await repo.load(db,s);
    if(row.version!==input.version)throw new SetupConflict('Schedule changed. Refresh before generating.');
    preserveHours(input.plan,row.draft);
    const refs=await repo.references(db,s);
    validateRefs(input.plan,refs);
    return generate(input.plan,row,refs,await repo.availability(db,s),input.settings);
  }
  if (!mutation) return readPlan(s,actor,s.manage,scope.extend({start:z.string().date()}).parse(body).start,student);
  const input=write.parse(body);
  const publish=action==='publish';
  const version=await transaction(client=>savePlan(client,actor,input,publish));
  let notification='';
  if (publish && input.notify) {
    notification='Notification not queued. Check campus and communication permissions.';
    if (actor.tenantId===target||actor.isCompanyRole) {
      try {
        const result=await sendCommunicationMessage({token,campusId,title:input.calendar?'Academic calendar updated':'Schedule updated',
          body:'Check your timetable and academic calendar for changes.',notificationCode:'TIMETABLE_PUBLISHED',
          targetRoles:['PARENT','STUDENT','TEACHER'],metaJson:{deepLink:input.calendar?'academic_calendar.html':'timetable.html'}},'publication',target);
        if (result.ok) notification='Queued for '+result.recipientCount+' recipients.';
      } catch { console.warn('timetable_notification_failed',{version}); }
    }
  }
  return {version,notification};
}
export class AccessDenied extends Error {}
