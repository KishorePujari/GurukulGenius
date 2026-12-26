import {z} from 'zod';
import * as repo from '../repositories/campus-setup.js';
import {facts} from '../repositories/readiness.js';
import {evaluate} from './readiness.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {resolveProfileAccess,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {recipient} from '../repositories/executive-reporting.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {communicationActions} from './feature-policy.js';
import {resolvePreference} from './notifications-service.js';
import {enabled} from './giving.js';
import type {Client} from '../repositories/people-import.js';

const uuid=z.string().uuid();
const task=z.string().min(1).max(40);
const date=z.string().date();
const scope={institutionId:uuid,campusId:uuid,revision:z.number().int().nonnegative()};
export const setupInput=z.union([
  z.object({institutionId:uuid,campusId:z.undefined().optional(),action:z.literal('SUMMARY')}).strict(),
  z.object({institutionId:uuid,campusId:uuid.optional(),action:z.literal('READ')}).strict(),
  z.object({...scope,action:z.enum(['START','LAUNCH'])}).strict(),
  z.object({...scope,action:z.literal('ASSIGN'),key:task,owner:uuid,due:date}).strict(),
  z.object({...scope,action:z.literal('RESET'),key:task}).strict(),
  z.object({...scope,action:z.literal('DEFER'),key:task,reason:z.string().trim().min(3).max(240),until:date.optional()}).strict()
]);
export class SetupDenied extends Error {}
const canRead=(a:Actor)=>(a.isCompanyRole||['SUPER_ADMIN','CAMPUS_ADMIN'].includes(a.roleCode))&&
  !a.disabledFeatures.has('CAMPUS_MANAGEMENT')&&a.permissions.some(p=>['campus.read','campus.manage'].includes(p));
const manages=(a:Actor)=>a.roleCode!=='CAMPUS_ADMIN'&&a.permissions.includes('campus.manage');
const code='CAMPUS_SETUP';
const modules=['CAMPUS_MANAGEMENT','ACADEMICS_MANAGEMENT','STAFF_MANAGEMENT','STUDENT_MANAGEMENT','TIMETABLE','FEES_MANAGEMENT'];
async function flags(c:Client,id:string){
  const rules=new Map<string,(site:string)=>boolean>();
  for(const name of modules)rules.set(name,await enabled(c,id,name));
  return (site:string,name:string)=>rules.get(name)?.(site)??true;
}
function checks(r:Record<string,any>,on:Awaited<ReturnType<typeof flags>>){
  function item(key:string,label:string,page:string,grant:string,level:string,done:boolean,feature='',applies=true,examples:string[]=[],count=examples.length){
    return {key,label,page,grant,level,done,feature,applies:!!applies&&on(r.id,feature),examples:examples.slice(0,4),count};
  }
  return [
    item('year','Set the current academic year','academic_years_master','masters.manage','Blocker',!!r.year),
    item('classes','Enable classes or programmes','campus_management','campus.manage','Required',r.classes,'ACADEMICS_MANAGEMENT'),
    item('subjects','Map subjects to classes','courses_master','courses.manage','Required',!r.unmapped.length,'ACADEMICS_MANAGEMENT',r.classes,r.unmapped),
    item('teachers','Add teaching staff','staff_settings','hr.manage','Recommended',r.teachers,'STAFF_MANAGEMENT'),
    item('staffing','Assign section staff','class_sections','academics.manage','Recommended',!r.unstaffed.length,'ACADEMICS_MANAGEMENT',r.sections,r.unstaffed),
    item('students','Enrol students','students','students.manage','Recommended',r.students>0,'STUDENT_MANAGEMENT'),
    item('parents','Add missing parent records','students','students.manage','Recommended',!r.missing,'STUDENT_MANAGEMENT',r.students>0,[],r.missing),
    item('timetable','Publish the timetable','manage_timetable','timetable.manage','Recommended',r.timetable,'TIMETABLE',r.sections),
    item('fees','Configure fee plans','fees_collections','fees.plan.manage','Optional',r.fees,'FEES_MANAGEMENT')
  ];
}
type Check=ReturnType<typeof checks>[number];
const required=(t:Check)=>['Blocker','Required'].includes(t.level);
const actionable=(a:Actor,t:Check)=>a.permissions.includes(t.grant)&&!a.disabledFeatures.has(t.feature);
async function owner(c:Client,institutionId:string,campusId:string,profileId:string){
  const p=await recipient(c,{institutionId,profileId},code);
  if(!p||!['SUPER_ADMIN','CAMPUS_ADMIN'].includes(p.roleCode))return;
  const auth=await resolveProfileAccess({targetInstitutionId:institutionId,targetCampusId:campusId},{accountId:p.accountId,activeProfile:p});
  if(auth.ok&&canRead(auth.access))return {p,a:auth.access};
}

// Only dashboard reads may reuse aggregate facts. Always re-evaluate access,
// feature switches and permissions, and never cache an authorization decision.
const summaries=new Map<string,{expires:number;rows:Record<string,any>[]}>();
export async function setup(a:Actor,input:z.infer<typeof setupInput>){
  const {institutionId:id,campusId:site}=input;
  if(!canRead(a)||(!a.isCompanyRole&&a.tenantId!==id)||(site&&!a.allowedCampusIds.includes(site)))throw new SetupDenied();
  const manage=manages(a);
  const summary=input.action==='SUMMARY';
  const writing=input.action!=='READ'&&!summary;
  if(writing&&!manage)throw new SetupDenied();
  const response=await transaction(async c=>{
    const school=await facts(c,id,writing);
    const on=await flags(c,id);
    const ids=(site?[site]:a.allowedCampusIds).filter(s=>on(s,'CAMPUS_MANAGEMENT'));
    const key=id+':'+ids.join(',');
    const cached=summary?summaries.get(key):undefined;
    const rows=cached&&cached.expires>Date.now()?cached.rows:await repo.snapshot(c,id,ids);
    if(summary&&rows!==cached?.rows&&ids.length<=50){
      if(summaries.size>=128)summaries.delete(summaries.keys().next().value!);
      summaries.set(key,{expires:Date.now()+30000,rows:rows.map(r=>({...r,
        unmapped:r.unmapped.length?[true]:[],unstaffed:r.unstaffed.length?[true]:[],
        tasks:Object.fromEntries(Object.entries(r.tasks).map(([k,v])=>{
          const {owner,due,late,skip,until}=v as Record<string,unknown>;
          return [k,{owner,due,late,skip,until}];
        }))}))});
    }
    if(site&&!rows.length)throw new SetupDenied();
    const live=school.active&&school.state==='LIVE'&&!school.corporate;
    const people=site&&manage?await repo.owners(c,id,site):[];
    const campuses=rows.map((r:Record<string,any>)=>{
      const all=checks(r,on);
      const ready=all.every(t=>!t.applies||!required(t)||t.done);
      const items=all.filter(t=>manage||actionable(a,t)).map(t=>{
        const task=r.tasks[t.key];
        const mine=task?.owner===a.profileId;
        const status=!t.applies?'Not applicable':t.done?'Complete':task?.skip?(task.until?'Deferred':'Exempt'):task?.late?'Overdue':'Pending';
        return {key:t.key,label:t.label,page:actionable(a,t)?t.page:null,level:t.level,status,mine,
          count:!summary&&t.applies&&actionable(a,t)?t.count:0,examples:!summary&&t.applies&&actionable(a,t)?t.examples:[],due:task?.due,
          assignment:site&&manage?task:undefined};
      });
      const relevant=items.filter(t=>!['Not applicable','Exempt'].includes(t.status));
      return {id:r.id,name:r.name,stage:r.stage,revision:r.revision,year:r.year,items,
        ready:manage?ready:undefined,canLaunch:manage&&ready&&live&&r.stage==='ONBOARDING',
        total:relevant.length,completed:relevant.filter(t=>t.status==='Complete').length};
    });
    if(summary)return {manage,campuses:campuses.map(s=>({...s,items:s.items.filter(t=>['Pending','Overdue'].includes(t.status))}))};
    if(input.action==='READ'){
      const base=evaluate(school,false);
      return {campuses,manage,people,live,school:manage?{state:base.state,score:base.score,
        missing:base.checks.filter(t=>!t.done&&t.required&&['year','users','courses_master','subjects_master','campus_management'].includes(t.key)).map(t=>t.label)}:undefined};
    }
    const r=rows[0],s=campuses[0];
    let stage=r.stage;
    if(input.action==='START'&&stage==='DRAFT')stage='ONBOARDING';
    else if(input.action==='LAUNCH'&&s.canLaunch)stage='LIVE';
    else if('key' in input){
      const t=checks(r,on).find(t=>t.key===input.key);
      if(!t||!t.applies||t.done)throw new SetupConflict('Refresh to see the remaining tasks.');
      if(input.action==='DEFER'&&(required(t)||(!input.until&&t.level!=='Optional')))
        throw new SetupConflict('Only optional items can be exempted. Required items cannot be postponed.');
      if(input.action==='ASSIGN'){
        if(!people.some((p:{id:string})=>p.id===input.owner))throw new SetupDenied();
        const target=await owner(c,id,input.campusId,input.owner);
        if(!target||!actionable(target.a,t))throw new SetupConflict('Choose an administrator with permission for this task.');
      }
    }else throw new SetupConflict('Complete required setup and launch the institution first.');
    await repo.change(c,a,id,input.campusId,input.revision,input.action,stage,'key' in input?input:undefined);
    return {saved:true};
  });
  if(writing||input.action==='READ')for(const key of summaries.keys())if(key.startsWith(id+':'))summaries.delete(key);
  return response;
}

export async function processSetup(limit:number){
  for(let i=0;i<limit;i++){
    const worked=await transaction(async c=>{
      const j=await repo.claim(c);
      if(!j)return false;
      const target=await owner(c,j.institutionId,j.campusId,j.profileId);
      const [row]=await repo.snapshot(c,j.institutionId,[j.campusId]);
      const t=row&&checks(row,await flags(c,j.institutionId)).find(t=>t.key===j.task);
      const active=!!(target&&t?.applies&&!t.done&&actionable(target.a,t));
      if(active&&target&&communicationActions(target.a.permissions,target.a.disabledFeatures).inbox){
        const {p}=target;
        const rule=await policy(c,j,code,p.roleCode);
        if(rule&&resolvePreference(rule.catalog,{roleCode:p.roleCode,institutionId:j.institutionId},
          rule.defaults,rule.policies,rule.flags,p.preference==null?new Map():new Map([[code,p.preference]])).enabled)
          await enqueue(c,j,[j.profileId],j.late?'Campus setup overdue':'Campus setup',
            'A setup task is due '+j.due+'. See Today’s Work.',{role:p.roleCode,code,sender:'Campus setup',deepLink:'dashboard.html',priority:'NORMAL'});
      }
      await repo.schedule(c,j,active);
      return true;
    });
    if(!worked)break;
  }
}
