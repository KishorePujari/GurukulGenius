import {z} from 'zod';
import {env} from '../config.js';
import type {Client} from '../repositories/people-import.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import * as crm from '../repositories/admissions-crm.js';
import * as reg from '../repositories/enrollment.js';
import {audit} from '../repositories/admission-portal.js';
import {recipient} from '../repositories/executive-reporting.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {resolveProfileAccess,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {communicationActions} from './feature-policy.js';
import {enabled} from './giving.js';

export const crmActions=['crm','crmSettings','crmHistory','followUp','crmCall'] as const;
const code='ADMISSIONS_CRM';
const identity=z.object({id:z.string().uuid(),version:z.number().int().positive()});
const query=z.object({page:z.number().int().min(1).max(100000).default(1),
  filter:z.enum(['Open','Mine','Due','Unassigned','Escalated','Incomplete','Payment','Documents','Offer','Accepted','Waiting']).default('Open')});
const follow=identity.extend({advisor:z.string().uuid().nullable(),callback:z.string().datetime().nullable(),
  outcome:z.enum(['Assigned','Called','No answer','Visit planned','Interested','Documents requested','Payment reminder','Completed']),
  note:z.string().trim().max(500).default('')});

async function members(c:Client,s:reg.Scope,resolve=resolveProfileAccess){
  const people=[];
  for(const row of await crm.rotation(c,s)){
    const p=await recipient(c,{institutionId:s.institutionId,profileId:row.id},code);
    if(!p||['STUDENT','PARENT'].includes(p.roleCode))continue;
    const auth=await resolve({targetInstitutionId:s.institutionId,targetCampusId:s.campusId},
      {accountId:p.accountId,activeProfile:p});
    if(!auth.ok)continue;
    const a=auth.access;
    if(!a.allowedCampusIds.includes(s.campusId)||!a.permissions.includes('admissions.manage')||
      a.disabledFeatures.has('ADMISSIONS')||a.disabledFeatures.has('STUDENT_MANAGEMENT'))continue;
    people.push({...row,role:p.roleCode,preference:p.preference,inbox:communicationActions(a.permissions,a.disabledFeatures).inbox});
  }
  return people;
}

export async function crmAction(c:Client,s:reg.Scope,a:Actor,op:string,body:unknown){
  if(op==='crmSettings'){
    const {join,automate}=z.object({join:z.boolean().optional(),automate:z.boolean().optional()}).parse(body);
    if(automate!==undefined&&!a.permissions.includes('admissions.approve'))throw new SetupConflict('Approval access required.');
    if(join!==undefined&&a.tenantId!==s.institutionId)throw new SetupConflict('Join using a school profile.');
    await crm.settings(c,s,a.profileId,join,automate);
    await reg.audit(c,s,a,op,s.campusId);
    return {status:'Preferences saved.'};
  }
  if(op==='crm'){
    const {filter,page}=query.parse(body);
    const team=(await members(c,s)).map(({id,name,workload,admitted})=>({id,name,workload,admitted}));
    const finance=a.permissions.includes('fees.report.view')&&!a.disabledFeatures.has('FEES_MANAGEMENT')&&
      (await enabled(c,s.institutionId,'FEES_MANAGEMENT'))(s.campusId);
    return {...await crm.dashboard(c,s,a.profileId,filter,page,finance),team,joined:team.some(t=>t.id===a.profileId),
      local:a.tenantId===s.institutionId,automate:await crm.policy(c,s)};
  }
  const {id,version}=identity.parse(body);
  const req=await reg.request(c,s,id,op==='crmCall');
  if(!req||req.version!==version)throw new SetupConflict('Application changed. Refresh and try again.');
  await reg.audit(c,s,a,op,id);
  if(op==='crmHistory')return {history:await crm.history(c,s,id)};
  if(['Admitted','Cancelled','Rejected'].includes(req.status))throw new SetupConflict('This case is closed.');
  if(op==='crmCall')return {mobile:req.data.mobile};
  const f=follow.parse(body);
  if(f.advisor&&!(await members(c,s)).some(m=>m.id===f.advisor))throw new SetupConflict('Choose a current campus counsellor.');
  if(!f.callback&&f.outcome!=='Completed'||f.callback&&Date.parse(f.callback)<=Date.now())
    throw new SetupConflict('Schedule a future callback or mark the follow-up completed.');
  if(f.note&&env.STUDENT_PII_SECRET.trim().length<32)throw new SetupConflict('Student encryption is required.');
  await crm.follow(c,s,id,f.advisor,f.callback);
  await crm.log(c,s,id,f.outcome,a.profileId,f.note);
  return {status:'Follow-up recorded.'};
}

async function alert(c:Client,j:crm.Job,team:Awaited<ReturnType<typeof members>>,message:string){
  for(const m of team){
    if(!m.inbox)continue;
    const rule=await policy(c,j,code,m.role);
    if(!rule||!resolvePreference(rule.catalog,{roleCode:m.role,institutionId:j.institutionId},rule.defaults,
      rule.policies,rule.flags,m.preference==null?new Map():new Map([[code,m.preference]])).enabled)continue;
    await enqueue(c,j,[m.id],'Admissions follow-up',message+' Open Admissions > CRM.',
      {role:m.role,code,sender:'Admissions',deepLink:'admissions.html',priority:'NORMAL'});
  }
}
const day=86400000;
export async function handle(c:Client,j:crm.Job,resolve=resolveProfileAccess){
  const now=j.clock.getTime();
  for(const feature of ['ADMISSIONS','STUDENT_MANAGEMENT']){
    if(!(await enabled(c,j.institutionId,feature))(j.campusId))return crm.advance(c,j,new Date(now+3600000));
  }
  const expiry=j.status==='Verified'&&!j.accepted?j.expires?.getTime():undefined;
  const automatic=await crm.policy(c,j);
  if(automatic&&(j.status==='Waiting'||expiry&&expiry<=now)){
    const t=(await reg.sections(c,j,true,j.offering)).find(x=>x.current&&x.id===j.section);
    if(t&&expiry&&expiry<=now){
      await reg.review(c,j,j.id,'Cancelled',{reason:'Offer expired'});
      await crm.log(c,j,j.id,'Expired offer released');
      await audit(c,j,j.id,'release');
      await crm.wake(c,j,j.section);
      return;
    }
    if(t&&j.status==='Waiting'&&(t.seats===null||t.used<t.seats)&&await crm.front(c,j,j.section)===j.id){
      await reg.review(c,j,j.id,'Reserved',{});
      await crm.log(c,j,j.id,'Promoted from waitlist');
      await audit(c,j,j.id,'promote');
      await crm.wake(c,j,j.section);
      return;
    }
  }
  const team=await members(c,j,resolve);
  const owner=team.find(t=>t.id===j.advisor)??team[0];
  const assigned=owner?.id??null;
  const changed=assigned!==j.advisor;
  let reminded=changed?false:j.reminded,escalated=changed?false:j.escalated;
  const next:number[]=[];
  if(expiry&&expiry>now)next.push(expiry);
  if(j.status==='Waiting'&&automatic)next.push(now+3600000);
  if(owner&&j.callback){
    const due=j.callback.getTime();
    if(now>=due&&!reminded){
      await alert(c,j,[owner],expiry?'Review an admission offer before expiry.':'An admissions callback is due.');
      reminded=true;
    }else if(changed)await alert(c,j,[owner],'A new enquiry has been assigned to you.');
    if(now>=due+day&&!escalated){
      await alert(c,j,team,'An admissions follow-up is overdue by one day.');
      escalated=true;
    }
    if(!reminded)next.push(due);
    if(!escalated)next.push(due+day);
  }
  await crm.advance(c,j,next.length?new Date(Math.min(...next)):null,assigned,reminded,escalated);
  if(changed)await crm.log(c,j,j.id,assigned?'Automatically assigned':'Assignment released');
  if(escalated&&!j.escalated)await crm.log(c,j,j.id,'Overdue escalation');
}
export async function processAdmissions(limit:number){
  let count=0;
  while(count<limit){
    const worked=await transaction(async c=>{
      const j=await crm.claim(c);
      if(!j)return false;
      await c.query('SAVEPOINT admission_job');
      try{await handle(c,j);}
      catch(e){
        await c.query('ROLLBACK TO SAVEPOINT admission_job');
        await crm.advance(c,j,new Date(Date.now()+300000));
        console.error('admissions_job_failed',{code:(e as {code?:string}).code});
      }
      return true;
    });
    if(!worked)break;
    count++;
  }
  return count;
}
