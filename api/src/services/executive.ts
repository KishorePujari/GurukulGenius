import {z} from 'zod';
import {transaction} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {featureEnabled,communicationActions} from './feature-policy.js';
import type {Client} from '../repositories/people-import.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/executive.js';
import {settings} from '../repositories/executive-reporting.js';
import {intelligence} from './executive-intelligence.js';
import {request,simulate} from './strategic-planning.js';
const subscription=z.object({cadence:z.enum(['daily','weekly','off']),hour:z.number().int().min(0).max(23),
  weekday:z.number().int().min(0).max(6),alerts:z.boolean()});

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const selection=z.object({yearId:uuid,campusId:uuid.optional()});
const leadership=['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'];
function deny():never{throw new AccessDenied('Executive dashboard unavailable for this scope.');}
export function rights(a:Actor){
  const has=(p:string)=>a.permissions.includes(p);
  if(!leadership.includes(a.roleCode)||!has('dashboard.executive.view')||a.disabledFeatures.has('EXECUTIVE_DASHBOARD'))deny();
  const finance=!a.disabledFeatures.has('FEES_MANAGEMENT');
  return {
    students:!a.disabledFeatures.has('STUDENT_MANAGEMENT')&&(has('students.view')||has('students.manage')),
    exams:!a.disabledFeatures.has('EXAMS_MANAGEMENT')&&has('exams.report'),
    fees:finance&&has('fees.report.view'),
    books:finance&&has('fees.books.view')&&['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN'].includes(a.roleCode)
  };
}
type Metrics=Awaited<ReturnType<typeof repo.metrics>>;
export function summarize(m:Metrics,ids:string[],scope:repo.Slice,shared=false){
  const include=(r:{id:string})=>ids.includes(r.id);
  const visible=(set:string[])=>ids.every(id=>set.includes(id));
  const enrollment=m.students.filter(include),exams=m.exams.filter(include),fees=m.fees.filter(include);
  const journal=m.books.filter(r=>r.id===null?shared:ids.includes(r.id));
  const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
  const money=(values:string[])=>values.reduce((a,b)=>a+BigInt(b),0n).toString();
  const assessed=sum(exams.map(r=>r.assessed));
  const passed=sum(exams.map(r=>r.passed));
  const income=money(journal.map(r=>r.income)),expense=money(journal.map(r=>r.expense));
  return {
    enrollment:visible(scope.students)?{students:sum(enrollment.map(r=>r.count)),
      admissions:sum(enrollment.filter(r=>r.month).map(r=>r.count))}:null,
    exams:visible(scope.exams)?{assessed,passed,average:assessed?sum(exams.map(r=>r.marks))/assessed:null,
      passRate:assessed?100*passed/assessed:null}:null,
    fees:visible(scope.fees)?{invoices:sum(fees.map(r=>r.invoices)),paid:money(fees.map(r=>r.paid)),
      balance:money(fees.map(r=>r.balance)),overdue:money(fees.map(r=>r.overdue))}:null,
    books:visible(scope.books)?{income,expense,net:String(BigInt(income)-BigInt(expense)),
      central:shared?money(journal.filter(r=>!r.id).map(r=>r.expense)):null,posted:journal.length>0}:null
  };
}

const change=selection.extend({campusId:uuid,metric:z.enum(['admissions','passRate','overdue','net']),
  goal:z.number().int().safe().nullable()}).refine(t=>t.goal===null||(
    (t.metric==='net'||t.goal>=0)&&(t.metric!=='passRate'||t.goal<=100)),'Invalid KPI goal');
const sources={admissions:'students',passRate:'exams',overdue:'fees',net:'books'} as const;
const cache=new Map<string,{at:number;data:Metrics}>();
async function snapshot(c:Client,scope:repo.Slice,useCache:boolean){
  const key=JSON.stringify(scope);
  const hit=useCache?cache.get(key):undefined;
  if(hit&&Date.now()-hit.at<60000)return hit;
  const fresh={data:await repo.metrics(c,scope),at:Date.now()};
  if(useCache){
    if(cache.size>=128)cache.delete(cache.keys().next().value!);
    cache.set(key,fresh);
  }
  return fresh;
}

export function project(trend:{month:string;admissions?:number;income?:string;expense?:string}[],year:repo.Period,today:string){
  const current=today.slice(0,7);
  const recent=trend.filter(r=>r.month<current&&r.month+'-01'>=year.start).slice(-3);
  if(recent.length!==3||today>year.end||today<year.start)return null;
  const expected=new Date(current+'-01T00:00:00Z');
  expected.setUTCMonth(expected.getUTCMonth()-3);
  for(const entry of recent){
    if(entry.month!==expected.toISOString().slice(0,7))return null;
    expected.setUTCMonth(expected.getUTCMonth()+1);
  }
  const next=new Date(current+'-01T00:00:00Z');
  next.setUTCMonth(next.getUTCMonth()+1);
  const month=next.toISOString().slice(0,7);
  next.setUTCMonth(next.getUTCMonth()+1,0);
  if(next.toISOString().slice(0,10)>year.end)return null;
  const avg=(values:number[])=>Math.round(values.reduce((a,b)=>a+b,0)/3);
  const admissions=recent.every(r=>r.admissions!=null)&&recent.some(r=>r.admissions)
    ?avg(recent.map(r=>r.admissions!)):null;
  const net=recent.every(r=>r.income!=null&&r.expense!=null)&&recent.some(r=>Number(r.income)||Number(r.expense))
    ?avg(recent.map(r=>Number(r.income)-Number(r.expense))):null;
  return admissions==null&&net==null?null:{month,from:recent[0].month,to:recent[2].month,admissions,net};
}

export async function execute(c:Client,a:Actor,institution:string,body:unknown,useCache=false,edit=false){
  const access=rights(a);
  if(institution!==a.tenantId&&!a.isCompanyRole)deny();
  const options=await school.options(institution,a,undefined,c);
  const flags=await repo.flags(c,institution,options.campuses.map((r:{id:string})=>r.id));
  const enabled=(id:string,code:string)=>flags.some(f=>f.id===id&&f.code===code&&
    featureEnabled(f.product,f.school,f.campus,f.overrides));
  const campuses:{id:string;name:string}[]=options.campuses.filter((r:{id:string})=>enabled(r.id,'EXECUTIVE_DASHBOARD'));
  const years:(repo.Period&{current:boolean})[]=options.years.filter((y:repo.Period)=>y.start&&y.end&&y.end>=y.start);
  const {yearId,campusId}=selection.partial({yearId:true}).parse(body);
  const year=yearId?years.find(y=>y.id===yearId):years.find(y=>y.current)??years[0];
  const selected=campuses.filter(r=>!campusId||campusId===r.id);
  if(!year||!selected.length)deny();
  const ids=selected.map(r=>r.id);
  const slice=(allowed:boolean,code:string)=>allowed?ids.filter(id=>enabled(id,code)):[];
  const books=slice(access.books,'FEES_MANAGEMENT');
  const scope={institution,year,students:slice(access.students,'STUDENT_MANAGEMENT'),
    exams:slice(access.exams,'EXAMS_MANAGEMENT'),fees:slice(access.fees,'FEES_MANAGEMENT'),books,
    shared:!campusId&&books.length===flags[0]?.active};
  const canManage=a.permissions.includes('dashboard.targets.manage');
  const allowed=(t:repo.Target)=>scope[sources[t.metric]].includes(t.campusId);
  if(edit){
    const target=change.parse(body);
    if(!canManage||!allowed(target))deny();
    await repo.changeTarget(c,a,scope,target);
  }
  const targets=(await repo.targets(c,scope,ids)).filter(allowed);
  await repo.audit(c,a,scope);
  const hit=await snapshot(c,scope,useCache);
  const data=hit.data;
  const total=summarize(data,ids,scope,scope.shared);
  const rows=selected.map(r=>({...r,...summarize(data,[r.id],scope)}));
  const trend=[];
  const date=new Date(year.start.slice(0,7)+'-01T00:00:00Z');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  for(let i=0;i<36;i++){
    const month=date.toISOString().slice(0,7);
    if(month>year.end.slice(0,7)||month>today.slice(0,7))break;
    const values=summarize({students:data.students.filter(r=>r.month===month),books:data.books.filter(r=>r.month===month),
      fees:[],exams:[]},ids,scope,scope.shared);
    trend.push({month,admissions:values.enrollment?.admissions,income:values.books?.income,expense:values.books?.expense});
    date.setUTCMonth(date.getUTCMonth()+1);
  }
  const prior=years.filter(y=>y.end<year.start).sort((a,b)=>b.end.localeCompare(a.end))[0];
  const previous=prior?{year:prior,total:summarize((await snapshot(c,{...scope,year:prior},useCache)).data,ids,scope,scope.shared)}:null;
  const eligible=a.permissions.includes('dashboard.intelligence.view')&&!a.disabledFeatures.has('EXECUTIVE_INTELLIGENCE')
    ?rows.filter(r=>enabled(r.id,'EXECUTIVE_INTELLIGENCE')):[];
  const analysis=eligible.length?await intelligence(c,institution,a.roleCode,year,years,today,eligible,data,targets,trend.map(t=>t.month)):null;
  const planning=a.permissions.includes('dashboard.planning.simulate')&&!a.disabledFeatures.has('STRATEGIC_PLANNING')
    ?rows.filter(r=>r.enrollment&&enabled(r.id,'STRATEGIC_PLANNING')).map(r=>({id:r.id,finance:!!r.books})): [];
  return {campuses,years,yearId:year.id,rows,total,trend,analysis,planning,at:hit.at,whole:!campusId&&ids.length===flags[0]?.active,
    previous,forecast:project(trend,year,today),targets,canManage};
}
export async function runPlan(c:Client,a:Actor,institution:string,body:unknown){
  const input=request.parse(body);
  if(input.institutionId!==institution)deny();
  const report=await execute(c,a,institution,input,true);
  const scope=report.planning.find(p=>p.id===input.campusId);
  const enrollment=report.rows[0].enrollment;
  if(!scope||!enrollment)deny();
  const result=simulate(input,enrollment.students,scope.finance);
  await repo.auditPlan(c,a,institution,input.yearId,input.campusId,input.horizon);
  return result;
}
export async function executive(token:string,raw:string,body:unknown){
  const action=z.enum(['schools','report','target','schedule','simulate']).parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target});
  if(!auth.ok)deny();
  const a=auth.access;
  rights(a);
  const schools=await school.schools(a);
  if(!target)return {schools};
  if(!schools.some((r:{id:string})=>r.id===target))deny();
  const canSchedule=target===a.tenantId&&communicationActions(a.permissions,a.disabledFeatures).inbox;
  if(action==='schedule'&&!canSchedule)deny();
  if(action==='simulate')return transaction(c=>runPlan(c,a,target,body));
  return transaction(async c=>{
    const report=await execute(c,a,target,body,true,action==='target');
    return {...report,canSchedule,
      schedule:canSchedule?await settings(c,target,a,action==='schedule'?subscription.parse(body):undefined):null};
  });
}
