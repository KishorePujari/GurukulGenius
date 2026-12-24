import {z} from 'zod';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';
import {schools} from '../repositories/timetable.js';
import {campuses} from '../repositories/people-import.js';
import {lock,type Store} from '../repositories/procurement.js';
import {scope,audit} from '../repositories/finance.js';
import * as repo from '../repositories/facilities.js';
import * as assets from '../repositories/assets.js';
import * as books from '../repositories/books.js';
import {plusMonths} from './assets.js';
import {env} from '../config.js';

const id=z.string().uuid().transform(v=>v.toLowerCase());
const label=z.string().trim().min(3).max(100);
const note=z.string().trim().min(3).max(500);
const date=z.string().date().refine(v=>v>='1900-01-01'&&v<'2200-01-01');
const amount=z.number().int().positive().max(999999999999);
const ref=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{1,59}$/);
const contract=z.object({reference:ref,vendor:label,coverage:note,starts:date,expires:date,amount:amount.or(z.literal(0))})
  .refine(p=>p.starts<=p.expires,'Check contract dates.');
const assignment=z.object({technician:id,due:date,contract:id.optional()});
const plan=assignment.extend({title:label,location:label,frequency:z.number().int().min(1).max(120),
  tag:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./-]{1,23}$/).optional()});
const complaint=z.object({title:label,location:label,priority:z.enum(['Normal','Urgent']),details:note});
export type Contract=z.infer<typeof contract>;
export type Plan=z.infer<typeof plan>;
export type Complaint=z.infer<typeof complaint>;
const states=z.enum(['Reported','Assigned','In progress','Completed','Closed','Cancelled']);
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const enabled=async(s:Store,featureCode:string)=>(await resolveFeatureFlag({...s,featureCode})).isEnabled;
function deny():never{throw new AccessDenied('Facilities access required for this campus.');}
export function rights(a:TenantAccessProfile){
  const has=(key:string)=>a.permissions.includes(key);
  if(!has('facilities.view')||a.disabledFeatures.has('FACILITIES')||
    ['PARENT','STUDENT','VENDOR'].some(r=>a.roleCode===r||a.roleCodes?.includes(r)))deny();
  const manage=has('facilities.manage');
  return {manage,assets:manage&&has('assets.manage')&&has('assets.view')&&!a.disabledFeatures.has('FIXED_ASSETS'),
    expense:manage&&has('fees.books.view')&&has('fees.books.manage')&&!a.disabledFeatures.has('FEES_MANAGEMENT')&&
      ['SUPER_ADMIN','COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER'].includes(a.roleCode)};
}
export function transition(from:string,to:string,manage:boolean,mine:boolean,planned:boolean){
  if((manage||mine)&&(from==='Assigned'&&to==='In progress'||from==='In progress'&&to==='Completed'))return;
  if(manage&&(from==='Completed'&&['Closed','In progress'].includes(to)||
    !planned&&['Reported','Assigned','In progress'].includes(from)&&to==='Cancelled'))return;
  deny();
}
export async function facilities(token:string,raw:string,body:unknown,receipt?:Receipt){
  const action=z.enum(['schools','campuses','read','report','contract','plan','stop','assign','progress','expense','history']).parse(raw);
  const school=action==='schools'?undefined:z.object({institutionId:id}).parse(body).institutionId;
  const campus=!school||action==='campuses'?undefined:z.object({campusId:id}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:school,targetCampusId:campus});
  if(!auth.ok)deny();
  const a=auth.access,access=rights(a),actor=a.profileId;
  if(!school)return {schools:await schools(a)};
  const available=await campuses(school,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?actor:undefined);
  if(!campus)return {campuses:available};
  const s={institutionId:school,campusId:campus};
  if(!available.some((x:{id:string})=>x.id===campus)||!await enabled(s,'FACILITIES'))deny();
  if(access.assets&&!await enabled(s,'FIXED_ASSETS'))access.assets=false;
  if(access.expense&&!await enabled(s,'FEES_MANAGEMENT'))access.expense=false;
  if(!access.manage&&!['read','report','progress','history'].includes(action)||action==='expense'&&!access.expense)deny();
  const write=!['read','history'].includes(action),day=today();
  if(receipt && (receipt.campusId!==campus || receipt.institutionId!==school ||
    !['report','progress','assign'].includes(action)))deny();
  return workflowTransaction(receipt,a,async c=>{
    await scope(c,school,write);
    await lock(c,s,write);
    const log=(subject:string)=>audit(c,school,a,'facilities_'+action,{campus,subject});
    if(action==='read'){
      const p=z.object({tab:z.enum(['orders','plans','contracts']),q:z.string().trim().max(80).default(''),
        state:states.or(z.literal('')).default(''),page:z.number().int().min(0).max(100000).default(0)}).parse(body);
      if(p.tab!=='orders'&&!access.manage)deny();
      await log(p.tab);
      return {rows:await repo.list(c,s,actor,access.manage,p),access,day,...access.manage?await repo.choices(c,s):{}};
    }
    if(action==='report'){
      const p=complaint.parse(body);
      const key=await repo.report(c,s,actor,p);
      await repo.event(c,s,key,1,actor,'Reported',p.details);
      await log(key);
      return {id:key};
    }
    if(action==='contract'||action==='plan'){
      await repo.rescan(c,s);
      let key;
      if(action==='contract')key=await repo.contract(c,s,actor,contract.parse(body));
      else{
        const p=plan.parse(body);
        if(p.tag&&!access.assets)deny();
        if(p.due<day)throw new SetupConflict('Select today or a later date.');
        key=await repo.plan(c,s,actor,p);
        if(p.tag){
          const version=await repo.syncAsset(c,s,p.tag,p.due,p.frequency);
          await assets.event(c,s,actor,p.tag,version,'Facilities schedule',{due:p.due,frequency:p.frequency});
        }
      }
      await log(key);return {id:key};
    }
    const key=z.object({id}).parse(body).id;
    if(action==='history'){
      await log(key);
      return {events:await repo.history(c,s,actor,access.manage,key)};
    }
    if(action==='stop'){
      const tag=await repo.stop(c,s,key);
      if(tag){
        if(!access.assets)deny();
        const version=await repo.syncAsset(c,s,tag,null,0);
        await assets.event(c,s,actor,tag,version,'Facilities schedule stopped',{});
      }
      await log(key);return {saved:true};
    }
    const v=z.object({version:z.number().int().positive()}).parse(body).version;
    const r=await repo.order(c,s,actor,access.manage,key);
    if(r.version!==v)throw new SetupConflict('Work order changed. Refresh first.');
    let message='',state=r.state,assign,bill;
    if(action==='assign'){
      if(!['Reported','Assigned','In progress'].includes(state))throw new SetupConflict('Order cannot be reassigned.');
      const p=assignment.parse(body);
      if(p.due<day)throw new SetupConflict('Select today or a later date.');
      await repo.validate(c,s,p);
      await repo.rescan(c,s);
      assign={...p,manager:actor};state='Assigned';message='Due '+p.due;
    }else if(action==='progress'){
      const p=z.object({state:states,note}).parse(body);
      transition(state,p.state,access.manage,r.technician===actor,!!r.plan_id);
      state=p.state;message=p.note;
      if(state==='Closed'&&r.plan_id){
        const due=plusMonths(day,r.frequency);
        if(r.active)await repo.advance(c,s,r.plan_id,due);
        if(r.tag&&r.active){
          if(!access.assets)deny();
          const version=await repo.syncAsset(c,s,r.tag,r.active?due:null,r.frequency);
          await assets.event(c,s,actor,r.tag,version,'Service completed',{order:r.number,due:r.active?due:null});
        }
      }
    }else{
      if(state!=='Closed'||r.bill_id&&r.bill_state!=='Rejected')throw new SetupConflict('Close the order first or check the existing bill.');
      const p=z.object({vendor:label,bill:ref.refine(x=>!x.startsWith('AUTO-')),amount,day:date}).parse(body);
      if(p.day>day)throw new SetupConflict('Future service invoice date.');
      bill=await books.create(c,{...s,month:p.day.slice(0,7)},actor,a.accountId,
        {...p,category:'Maintenance',purpose:'Facilities WO '+r.number});
      message='Service bill submitted for approval.';
    }
    await repo.change(c,s,key,v,state,assign,bill);
    await repo.event(c,s,key,v+1,actor,action==='expense'?'Bill submitted':state,message);
    await log(key);
    return {saved:true};
  });
}
export async function runFacilities(){
  for(const s of await repo.pending(env.DEMO_INSTITUTION_CODE)){
    try{
      if(!await enabled(s,'FACILITIES')){
        await transaction(c=>repo.stamp(c,s));continue;
      }
      const notify=await enabled(s,'NOTIFICATIONS_CENTER');
      await transaction(async c=>{
        await scope(c,s.institutionId,true);
        await lock(c,s,true);
        const day=today();
        for(const r of await repo.generate(c,s,day))await repo.event(c,s,r.id,1,r.creator,'Scheduled','Preventive maintenance');
        if(notify)await repo.remind(c,s,day);
        await repo.stamp(c,s);
      });
    }catch(error){console.error('facilities_schedule_failed',{...s,code:(error as {code?:string}).code});}
  }
}
