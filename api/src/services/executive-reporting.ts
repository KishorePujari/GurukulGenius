import {transaction} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import * as repo from '../repositories/executive-reporting.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {resolveProfileAccess} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {execute} from './executive.js';
import {communicationActions} from './feature-policy.js';

type Report=Awaited<ReturnType<typeof execute>>;
const code='EXECUTIVE_REPORT';
export function due(job:repo.Settings&{lastDigest:string|null},now:Date){
  const local=new Date(now.getTime()+330*60000);
  const day=local.toISOString().slice(0,10);
  const digest=job.cadence!=='off'&&job.hour<=local.getUTCHours()&&
    (job.cadence==='daily'||job.weekday===local.getUTCDay())&&(!job.lastDigest||job.lastDigest<day);
  return {day,digest};
}

export function severity(metric:string,actual:number,goal:number){
  const margin=metric==='overdue'?goal-actual:actual-goal;
  if(margin<0)return 'breach';
  if(metric==='admissions'||goal===0||margin>Math.abs(goal)*0.1)return 'met';
  return 'warning';
}

export function assess(report:Report,day:string){
  const states:Record<string,string>={};
  const rows=new Map(report.rows.map(r=>[r.id,r]));
  const year=report.years.find(y=>y.id===report.yearId)!;
  const elapsed=Math.min(1,Math.max(0,(Date.parse(day)-Date.parse(year.start)+86400000)/
    (Date.parse(year.end)-Date.parse(year.start)+86400000)));
  for(const t of report.targets){
    const r=rows.get(t.campusId);
    if(!r||t.goal==null)continue;
    const actual={admissions:r.enrollment?.admissions,passRate:r.exams?.passRate,
      overdue:r.fees?.invoices?Number(r.fees.overdue):null,net:r.books?.posted?Number(r.books.net):null}[t.metric];
    if(actual==null)continue;
    const key=[report.yearId,t.campusId,t.metric,t.goal].join(':');
    // Admissions accumulate: until year end use pace, not the full annual target.
    states[key]=t.metric==='admissions'&&elapsed<1
      ?actual<t.goal*elapsed?'warning':'met':severity(t.metric,actual,t.goal);
  }
  return states;
}

export async function publish(c:Client,j:repo.Job,report:Report,role:string,now:Date){
  const {day,digest}=due(j,now);
  const states=assess(report,day);
  const changes=Object.entries(states).filter(([key,value])=>value==='breach'?j.states[key]!=='breach':
    value==='warning'&&(!j.states[key]||j.states[key]==='met'));
  const alert=j.alerts&&changes.length>0;
  if(digest||alert){
    const counts=Object.values(states);
    const breaches=counts.filter(v=>v==='breach').length;
    const warnings=counts.filter(v=>v==='warning').length;
    const title=digest?'Executive digest':changes.some(([,v])=>v==='breach')?'KPI breach':'Early warning';
    const names={admissions:'admissions',passRate:'pass rate',overdue:'overdue fees',net:'operating result'};
    const flags=report.targets.filter(t=>['warning','breach'].includes(states[[report.yearId,t.campusId,t.metric,t.goal].join(':')]));
    const risks=[...new Set(flags.map(t=>names[t.metric]))];
    const {enrollment,exams}=report.total;
    const body=[digest?report.rows.length+' campus(es) reviewed.':'',
      digest&&enrollment?enrollment.students+' enrollments, '+enrollment.admissions+' new admissions.':'',
      digest&&exams?.passRate!=null?'Exam pass rate: '+exams.passRate.toFixed(1)+'%.':'',
      digest&&report.forecast?.admissions!=null?'Next month: '+report.forecast.admissions+' admissions estimated.':'',
      digest&&report.analysis?.insights.some(i=>i.priority==='High')?'High-priority recommendations are available.':'',
      counts.length?(counts.length-breaches-warnings)+' on track, '+breaches+' breached, '+warnings+' at risk.':'No targets with available data.',
      risks.length?'Review '+risks.join(', ')+'.':'','Open Executive Dashboard for details.'].filter(Boolean).join(' ');
    await enqueue(c,{institutionId:j.institutionId,campusId:null},[j.profileId],title,body,
      {role,code,sender:'Executive Dashboard',deepLink:'executive.html',priority:alert?'HIGH':'NORMAL'});
  }
  await repo.finish(c,j,digest||alert?'Queued':'Checked',j.alerts?states:{},digest?day:j.lastDigest);
  return digest||alert;
}

async function run(c:Client,j:repo.Job){
  const now=new Date();
  if(!j.alerts&&!due(j,now).digest)return repo.finish(c,j,'Waiting');
  const p=await repo.recipient(c,j);
  if(!p)return repo.finish(c,j,'Access paused');
  const auth=await resolveProfileAccess({targetInstitutionId:j.institutionId},{accountId:p.accountId,activeProfile:p});
  if(!auth.ok||!communicationActions(auth.access.permissions,auth.access.disabledFeatures).inbox)
    return repo.finish(c,j,'Access paused');
  const rule=await policy(c,{institutionId:j.institutionId,campusId:p.campusId},code,p.roleCode);
  const prefs=new Map<string,boolean>();
  if(p.preference!=null)prefs.set(code,p.preference);
  if(!rule||!resolvePreference(rule.catalog,{roleCode:p.roleCode,institutionId:j.institutionId},
    rule.defaults,rule.policies,rule.flags,prefs).enabled)return repo.finish(c,j,'Notifications muted');
  const report=await execute(c,auth.access,j.institutionId,{},true);
  if(!report.years.some(y=>y.id===report.yearId&&y.current))return repo.finish(c,j,'No current year');
  return publish(c,j,report,p.roleCode,now);
}

export async function processReports(limit=10){
  let processed=0,queued=0;
  while(processed<limit){
    const result=await transaction(async c=>{
      const j=await repo.claim(c);
      if(!j)return null;
      try{return Boolean(await run(c,j));}
      catch(e){
        if(e instanceof AccessDenied)await repo.finish(c,j,'Access paused');
        else{
          console.error('executive_report_failed',{code:(e as {code?:string}).code});
          await repo.finish(c,j,'Retry');
        }
        return false;
      }
    });
    if(result===null)break;
    if(result)queued++;
    processed++;
  }
  if(processed)console.log('[executive-reports]',{processed,queued});
  return processed;
}
