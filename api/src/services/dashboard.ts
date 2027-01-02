import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {campuses as staffCampuses} from '../repositories/people-import.js';
import {wards} from '../repositories/timetable.js';
import * as repo from '../repositories/dashboard.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {dailyWork} from './daily-work.js';
import {approvalCounts} from '../repositories/daily-work.js';
import {AccessDenied} from './timetable.js';
import {SummaryCache} from './summary-cache.js';

const leadership=['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'];
const family=['PARENT','STUDENT'];
const finance=[...leadership,'FEE_COLLECTOR','ACCOUNTANT','FINANCE_ADMIN'];
const destinations={
  attendance_take:['ATTENDANCE_MANAGEMENT ATTENDANCE_TAKE','attendance.manage'],
  attendance_parent:['ATTENDANCE_MANAGEMENT ATTENDANCE_PARENT_VIEW','attendance.view attendance.manage'],
  leaves_root:['ATTENDANCE_LEAVES ATTENDANCE_MANAGEMENT','attendance.view attendance.manage'],
  attendance_leaves:['ATTENDANCE_LEAVES ATTENDANCE_MANAGEMENT','attendance.manage'],
  attendance_compliance:['ATTENDANCE_COMPLIANCE ATTENDANCE_MANAGEMENT','attendance.view attendance.manage'],
  homework_parent:['HOMEWORK','homework.view homework.manage'],manage_homework:['HOMEWORK','homework.manage'],
  timetable:['TIMETABLE','timetable.view'],academic_calendar:['TIMETABLE','timetable.view'],
  planning:['ACADEMIC_PLANNING','planning.view'],lms:['LMS','lms.view'],marks_entry:['EXAMS_MANAGEMENT','exams.marks.entry'],
  exams_dashboard:['EXAMS_MANAGEMENT','exams.view'],executive:['EXECUTIVE_DASHBOARD','dashboard.executive.view'],
  students:['STUDENT_MANAGEMENT','students.view students.manage'],admissions:['STUDENT_MANAGEMENT ADMISSIONS','admissions.view admissions.manage admissions.approve'],
  fees_collections:['FEES_MANAGEMENT','fees.view fees.manage fees.collect fees.report.view fees.reconcile'],
  expense_books:['FEES_MANAGEMENT','fees.books.view'],transport:['TRANSPORT_MANAGEMENT','transport.view transport.manage'],
  manage_library:['LIBRARY_MANAGEMENT','library.manage'],library:['LIBRARY_MANAGEMENT','library.view'],
  staff_settings:['STAFF_MANAGEMENT','hr.view hr.manage'],staff_attendance:['STAFF_MANAGEMENT','staff.attendance.manage'],
  workflow_approvals:['WORKFLOW_APPROVALS','hr.manage'],my_payslips:['PAYROLL_MANAGEMENT','payslip.self.view'],
  visitor:['VISITOR_MANAGEMENT','visitor.view'],hostel:['HOSTEL','hostel.view'],school_health:['HEALTH_RECORDS','health.view'],
  facilities:['FACILITIES','facilities.view'],school_store:['SCHOOL_STORE','store.view'],support:['SUPPORT_TICKETING','support.ticket.view'],
  notifications_communication:['COMMUNICATION_CENTER NOTIFICATIONS_CENTER','communication.view communication.send notifications.view notifications.manage'],
  circulars_feed:['CIRCULARS','circular.view circular.manage'],notice_board:['DIGITAL_NOTICE_BOARD','noticeboard.view noticeboard.manage'],
  personal_settings:['','']
};
const widgets={lessons:'planning',homework:'homework_parent',students:'students',library:'manage_library',fees:'fees_collections',
  routes:'transport',attendance:'attendance_compliance',inbox:'notifications_communication',shortcuts:'personal_settings'};
const keys=(dictionary:object,max:number)=>z.array(z.string().refine(key=>Object.hasOwn(dictionary,key))).max(max)
  .refine(items=>new Set(items).size===items.length);
export const layout=z.object({widgets:keys(widgets,9),actions:keys(destinations,8)}).strict()
  .refine(x=>!!(x.actions.length||x.widgets.length),'Choose at least one widget or action.');
export type Layout=z.infer<typeof layout>;
const base=z.object({institutionId:z.string().uuid(),profileId:z.string().uuid()});
const requests={
  landing:base.extend({studentId:z.string().uuid().optional(),campusId:z.string().uuid().optional()}).strict(),
  personal:base.extend({layout:layout.nullable(),revision:z.string().max(36),campusId:z.string().uuid().optional(),studentId:z.string().uuid().optional()}).strict(),
  assignments:base.strict(),
  assign:base.extend({roleCode:z.string().min(1).max(80),campusId:z.string().uuid().nullable(),layout:layout.nullable()}).strict()
};
const cache=new SummaryCache<Record<string,unknown>>(30000,500,256000);
const deny=():never=>{throw new AccessDenied('Dashboard unavailable for this selection.');};
function preset(w:string,actions:string):Layout{
  return {widgets:w.split(' '),actions:actions.split(' ')};
}
const templates:Record<string,Layout>={
  Leadership:preset('students fees inbox attendance shortcuts','students workflow_approvals attendance_leaves academic_calendar executive admissions fees_collections'),
  Teacher:preset('lessons inbox shortcuts','attendance_take manage_homework timetable attendance_leaves academic_calendar planning marks_entry'),
  Parent:preset('homework fees inbox shortcuts','homework_parent attendance_parent leaves_root timetable circulars_feed academic_calendar fees_collections transport'),
  Student:preset('homework inbox shortcuts','timetable homework_parent attendance_parent academic_calendar circulars_feed lms exams_dashboard library'),
  Transport:preset('routes inbox shortcuts','transport notifications_communication my_payslips'),
  Finance:preset('fees inbox shortcuts','fees_collections expense_books notifications_communication'),
  Library:preset('library inbox shortcuts','manage_library library notifications_communication'),
  HR:preset('inbox shortcuts','staff_settings staff_attendance workflow_approvals my_payslips'),
  Security:preset('inbox shortcuts','visitor transport notifications_communication'),
  Hostel:preset('inbox shortcuts','hostel students notifications_communication'),
  Admissions:preset('inbox shortcuts','admissions visitor students'),
  Health:preset('inbox shortcuts','school_health notifications_communication'),
  Service:preset('inbox shortcuts','facilities support notifications_communication'),
  Personal:preset('inbox shortcuts','notice_board circulars_feed my_payslips personal_settings')
};
const byRole:Record<string,string>={PARENT:'Parent',STUDENT:'Student',TEACHER:'Teacher',DRIVER:'Transport',ATTENDANT:'Transport',
  ACCOUNTANT:'Finance',FEE_COLLECTOR:'Finance',FINANCE_ADMIN:'Finance',LIBRARIAN:'Library',HR_ADMIN:'HR',SECURITY:'Security',
  HOSTEL_WARDEN:'Hostel',FRONT_DESK:'Admissions',HEALTH_OFFICER:'Health',TECHNICIAN:'Service'};
function template(role:string){return leadership.includes(role)?'Leadership':byRole[role]||'Personal';}
function roleKeys(role:string){
  const leader=leadership.includes(role);
  const allowed:Record<string,boolean>={
    lessons:role==='TEACHER',homework:family.includes(role),students:leader||role==='FRONT_DESK',
    library:role==='LIBRARIAN'||leader,fees:role==='PARENT'||finance.includes(role),
    routes:['DRIVER','ATTENDANT'].includes(role),attendance:leader,inbox:true,shortcuts:true
  };
  const actions=Object.keys(destinations).filter(key=>{
    if(key==='leaves_root')return family.includes(role);
    if(key==='attendance_leaves')return leader||role==='TEACHER';
    if(['fees_collections','expense_books'].includes(key))return finance.includes(role)||role==='PARENT'&&key==='fees_collections';
    if(['executive','attendance_compliance'].includes(key))return leader;
    if(family.includes(role))return ['homework_parent','attendance_parent','timetable','academic_calendar','exams_dashboard','lms',
      'transport','library','notifications_communication','circulars_feed','notice_board','personal_settings','support','school_store','hostel'].includes(key);
    if(['DRIVER','ATTENDANT'].includes(role))return ['transport','my_payslips','notifications_communication','notice_board','circulars_feed','personal_settings','support'].includes(key);
    return true;
  });
  return {widgets:Object.keys(allowed).filter(k=>allowed[k]),actions};
}
export function eligible(a:Actor){
  const pool=roleKeys(a.roleCode);
  const actions=pool.actions.filter(key=>{
    const [features,permissions]=destinations[key as keyof typeof destinations];
    return !features.split(' ').some(f=>a.disabledFeatures.has(f))&&(!permissions||permissions.split(' ').some(p=>a.permissions.includes(p)));
  });
  return {actions,widgets:pool.widgets.filter(key=>{
    if(key==='fees'&&!a.permissions.includes(a.roleCode==='PARENT'?'fees.view':'fees.report.view'))return false;
    if(key==='lessons'&&!a.permissions.includes('planning.teach'))return false;
    if(key==='routes'&&!a.permissions.includes('transport.view'))return false;
    return actions.includes(widgets[key as keyof typeof widgets]);
  })};
}
function intersect(x:Layout,pool:Layout){
  return {widgets:x.widgets.filter(k=>pool.widgets.includes(k)),actions:x.actions.filter(k=>pool.actions.includes(k))};
}
function check(x:Layout,pool:Layout){
  const valid=intersect(x,pool);
  if(x.widgets.length!==valid.widgets.length||x.actions.length!==valid.actions.length)deny();
}
export async function offlineLayout(c:Client,a:Actor){
  if(a.disabledFeatures.has('DASHBOARD')||!a.permissions.some(p=>p==='dashboard.view'||p==='dashboard.manage'))return null;
  const saved=await repo.layouts(c,a);
  const defaults=saved.layout||templates[template(a.roleCode)];
  const pool=eligible(a);
  return intersect(saved.personal||defaults,{widgets:intersect(defaults,pool).widgets,actions:pool.actions});
}

export async function workspace(c:Client,a:Actor,action:keyof typeof requests,body:unknown){
  const context=base.parse(body);
  if(context.institutionId!==a.tenantId||context.profileId!==a.profileId||a.disabledFeatures.has('DASHBOARD')||
    !a.permissions.some(p=>p==='dashboard.view'||p==='dashboard.manage'))deny();
  const canManage=leadership.includes(a.roleCode)&&a.permissions.includes('dashboard.manage');
  const school=['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN'].includes(a.roleCode);
  const sites=async()=>await staffCampuses(a.tenantId,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?a.profileId:undefined,c) as {id:string;name:string}[];
  if(action==='assignments'||action==='assign'){
    if(!canManage)deny();
    const campuses=await sites();
    const ids=campuses.map(x=>x.id);
    const {roles,assignments}=await repo.assignmentList(c,a,ids,school);
    if(action==='assignments')return {roles:roles.map(r=>({...r,template:template(r.code),pool:roleKeys(r.code)})),
      assignments,campuses,school,templates};
    const input=requests.assign.parse(body);
    if(!roles.some(r=>r.code===input.roleCode)||(input.campusId?!ids.includes(input.campusId):!school))deny();
    if(input.layout)check(input.layout,roleKeys(input.roleCode));
    await repo.assign(c,a,input.roleCode,input.campusId,input.layout);
    return {saved:true};
  }
  const saved=await repo.layouts(c,a);
  const revision=saved.revision||'default';
  const defaults=saved.layout||templates[template(a.roleCode)];
  const pool=eligible(a);
  const available={widgets:intersect(defaults,pool).widgets,actions:pool.actions};
  if(action==='personal'){
    const input=requests.personal.parse(body);
    if(revision!==input.revision)throw new SetupConflict('Your dashboard assignment changed. Refresh and try again.');
    if(input.layout)check(input.layout,available);
    await repo.choices(c,a,input.layout,revision);
    return {saved:true};
  }
  const input=requests.landing.parse(body);
  const current=intersect(saved.personal||defaults,available);
  const isFamily=family.includes(a.roleCode);
  const children=isFamily?await wards(a.tenantId,a,c):[];
  const child=children.find(w=>w.studentId===input.studentId)||(!input.studentId&&children.length===1?children[0]:undefined);
  if(input.studentId&&!child)deny();
  const campuses=isFamily?[]:await sites();
  const campusId=child?.campusId||input.campusId||campuses.find(x=>x.id===a.campusId)?.id||campuses[0]?.id;
  if(input.campusId&&!campuses.some(x=>x.id===input.campusId))deny();
  const data:Record<string,unknown>={};
  for(const key of current.widgets){
    if(!campusId||['attendance','shortcuts','inbox'].includes(key))continue;
    const load=()=>repo.summary(c,a,campusId,key,child?.studentId);
    data[key]=!isFamily&&['library','students','fees'].includes(key)
      ?await cache.read(JSON.stringify([a.tenantId,campusId,key]),load):await load();
  }
  if(campusId&&a.allowedCampusIds.includes(campusId)&&current.actions.includes('workflow_approvals')
    &&!['PARENT','STUDENT','VENDOR','ALUMNI_USER'].includes(a.roleCode)){
    data.approvals=await cache.read(JSON.stringify([a.tenantId,campusId,'approvals']),async()=>{
      const {qCount,eCount}=await approvalCounts(c,a.tenantId,[campusId],false);
      return {count:qCount+eCount};
    });
  }
  const work=campusId&&child&&a.permissions.includes('timetable.view')&&!a.disabledFeatures.has('TIMETABLE')
    ?await repo.familyPeriods(c,a.tenantId,campusId,child.studentId)
    :campusId?await dailyWork(c,a,a.tenantId,campusId):[];
  const labels=campusId?await repo.periodLabels(c,a.tenantId,campusId,work):[];
  const periods=work.map((p,i)=>({...p,...labels[i]}));
  return {canManage,available,current,defaults:intersect(defaults,available),data,periods,serverTime:new Date().toISOString(),revision,campuses,campusId,studentId:child?.studentId,student:child?.fullName,
    title:template(a.roleCode),personal:!!saved.personal};
}
export async function dashboard(token:string,raw:string,body:unknown){
  const action=z.enum(['landing','personal','assignments','assign']).parse(raw);
  const input=requests[action].parse(body);
  const selection=action==='landing'?requests.landing.parse(input):action==='personal'?requests.personal.parse(input):null;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:input.institutionId});
  if(!auth.ok)return deny();
  let actor=auth.access;
  if(actor.profileId!==input.profileId||actor.tenantId!==input.institutionId)deny();
  if(selection){
    const linked=family.includes(actor.roleCode)?await wards(actor.tenantId,actor):null;
    const child=linked?.find(w=>w.studentId===selection.studentId)||(!selection.studentId&&linked?.length===1?linked[0]:undefined);
    if(linked&&(selection.studentId&&!child||selection.campusId&&selection.campusId!==child?.campusId))deny();
    const campusId=linked?child?.campusId:selection.campusId||
      (actor.campusId&&actor.allowedCampusIds.includes(actor.campusId)?actor.campusId:actor.allowedCampusIds[0]);
    if(!linked&&campusId&&!actor.allowedCampusIds.includes(campusId))deny();
    if(campusId&&campusId!==actor.campusId){
      const scoped=await resolveTenantAccessFromToken({token,targetInstitutionId:input.institutionId,targetCampusId:campusId,
        linkedStudentCampus:async p=>p.profileId===actor.profileId&&child?.campusId===campusId});
      if(!scoped.ok)return deny();
      actor=scoped.access;
    }
    if(campusId)actor={...actor,campusId};
    if(!linked&&campusId)selection.campusId=campusId;
    if(child)selection.studentId=child.studentId;
  }
  return transaction(c=>workspace(c,actor,action,selection||input));
}
