import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import * as repo from '../repositories/assets.js';
import {scope,audit} from '../repositories/finance.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {record} from '../repositories/store-operations.js';
import {lock} from '../repositories/procurement.js';
import {schools} from '../repositories/timetable.js';
import {campuses} from '../repositories/people-import.js';
import {AccessDenied} from './timetable.js';
import {resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';

const id=z.string().uuid().transform(x=>x.toLowerCase());
const tag=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./-]{1,23}$/);
const sku=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,39}$/);
const label=z.string().trim().min(2).max(100);
const date=z.string().date().refine(d=>d>='1900-01-01'&&d<'2200-01-01');
const amount=z.number().int().min(0).max(9999999999999);
const frequency=z.number().int().min(1).max(120);
const registration=z.object({tag:tag.optional(),name:label,category:label,location:label,
  serial:z.string().trim().toUpperCase().min(1).max(80).optional(),sku:sku.optional(),
  started:date,cost:amount.positive(),salvage:amount,life:z.number().int().min(1).max(1200),
  warranty:date.optional(),due:date.optional(),frequency:frequency.optional()})
  .refine(p=>p.salvage<=p.cost&&(!p.frequency||p.due)&&(!p.due||p.due>=p.started)&&(!p.warranty||p.warranty>=p.started),
    'Check residual value, warranty and service dates.');
export type Registration=z.infer<typeof registration>&{tag:string};
export const observation=z.object({id,kind:z.enum(['Asset','Stock']),code:sku,
  condition:z.enum(['Found','Missing','Moved','Damaged','Counted']),actual:z.number().int().min(0).max(999999999999),
  note:z.string().trim().max(200).default('')}).refine(p=>p.kind==='Stock'?p.condition==='Counted':
    p.condition!=='Counted'&&p.actual===(p.condition==='Missing'?0:1)&&(p.condition==='Found'||p.note.length>=3),
    'Check quantity and add a note for missing, moved or damaged equipment.');
export type Observation=z.infer<typeof observation>;
const search=z.object({q:z.string().trim().max(100).default(''),page:z.number().int().min(0).max(100000).default(0)});
const actions=z.enum(['schools','campuses','read','register','history','custody','service','rounds','start','report','observe','finish']);
function deny():never{throw new AccessDenied('Fixed asset access required for this campus.');}
export function rights(a:TenantAccessProfile){
  const has=(key:string)=>a.permissions.includes(key);
  if(!has('assets.view')||a.disabledFeatures.has('FIXED_ASSETS')||
    ['PARENT','STUDENT','VENDOR'].some(r=>r===a.roleCode||a.roleCodes?.includes(r)))deny();
  const inventory=has('procurement.view')&&!a.disabledFeatures.has('PROCUREMENT');
  return {manage:has('assets.manage'),verify:has('assets.verify'),inventory,convert:inventory&&has('procurement.stock')};
}
export function plusMonths(start:string,n:number){
  const [y,m,d]=start.split('-').map(Number);
  const last=new Date(Date.UTC(y,m+n,0)).getUTCDate();
  return new Date(Date.UTC(y,m-1+n,Math.min(d,last))).toISOString().slice(0,10);
}
type Basis={started:string;cost:string|number;salvage:string|number;life:number};
export function valuation(row:Basis,day:string){
  const index=(d:string)=>Number(d.slice(0,4))*12+Number(d.slice(5,7));
  let months=index(day)-index(row.started);
  if(plusMonths(row.started,months)>day)months--;
  months=Math.max(0,Math.min(row.life,months));
  const cost=BigInt(row.cost),life=BigInt(row.life);
  const depreciation=((cost-BigInt(row.salvage))*BigInt(months)+life/2n)/life;
  return {months,depreciation:String(depreciation),value:String(cost-depreciation)};
}
export async function assets(token:string,raw:string,body:unknown,receipt?:Receipt){
  const action=actions.parse(raw);
  const school=action==='schools'?undefined:z.object({institutionId:id}).parse(body).institutionId;
  const campus=!school||action==='campuses'?undefined:z.object({campusId:id}).parse(body).campusId;
  const result=await resolveTenantAccessFromToken({token,targetInstitutionId:school,targetCampusId:campus});
  if(!result.ok)deny();
  const a=result.access,access=rights(a);
  if(!school)return {schools:await schools(a)};
  const available=await campuses(school,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?a.profileId:undefined);
  if(!campus)return {campuses:available};
  const s={institutionId:school,campusId:campus};
  const enabled=async(featureCode:string)=>(await resolveFeatureFlag({...s,featureCode})).isEnabled;
  if(!available.some((r:{id:string})=>r.id===campus)||!await enabled('FIXED_ASSETS'))deny();
  if(access.inventory&&!await enabled('PROCUREMENT'))access.inventory=access.convert=false;
  const write=!['read','history','rounds','report'].includes(action);
  if(write&&!( ['start','observe','finish'].includes(action)?access.verify:access.manage))deny();
  const day=new Date(Date.now()+19800000).toISOString().slice(0,10);
  if(receipt&&(receipt.institutionId!==school||receipt.campusId!==campus||action!=='observe'))deny();
  return workflowTransaction(receipt,a,async c=>{
    await scope(c,school,write);
    await lock(c,s,write);
    const log=(details:object)=>audit(c,school,a,'assets_'+action,{campus,...details});
    const actor=a.profileId;
    const {page,q}=search.parse(body);
    if(action==='read'){
      const {filter}=z.object({filter:z.enum(['all','assigned','due','expiring','expired']).default('all')}).parse(body);
      const {rows,summary}=await repo.read(c,s,day,filter,q,page);
      await log({page,filter});
      return {access,summary,day,rows:rows.map((r:Basis)=>({...r,...valuation(r,day)}))};
    }
    if(action==='register'){
      const p=registration.parse(body);
      if(p.started>day)throw new SetupConflict('In-service date cannot be in the future.');
      if(p.sku&&!access.convert)deny();
      const code=p.tag||'FA-'+randomUUID().slice(0,13).toUpperCase();
      const ref=p.sku?await record(c,s,actor,'Fixed asset',code,[{sku:p.sku,delta:-1}]):undefined;
      await repo.register(c,s,actor,{...p,tag:code},ref);
      await repo.event(c,s,actor,code,1,'Registered',{location:p.location,ref});
      await log({tag:code,ref});
      return {tag:code};
    }
    if(action==='history'){
      const p=z.object({tag}).parse(body);
      await log(p);
      return {rows:await repo.history(c,s,p.tag,page)};
    }
    if(action==='custody'||action==='service'){
      const p=z.object({tag,version:z.number().int().positive(),note:label}).parse(body);
      let details:object;
      if(action==='custody'){
        const v=z.object({location:label,employee:z.string().trim().min(1).max(80).nullable()}).parse(body);
        const holder=v.employee?await repo.employee(c,s,v.employee):null;
        await repo.update(c,s,p.tag,p.version,{location:v.location,holder:holder?.id||null});
        details={location:v.location,holder:holder?.name||'Unassigned',employee:v.employee};
      }else{
        const v=z.object({completed:z.boolean(),due:date.optional(),frequency:frequency.optional()}).parse(body);
        const due=v.due||(v.completed&&v.frequency?plusMonths(day,v.frequency):null);
        if(!v.completed&&!due||due&&due<day)throw new SetupConflict('Choose a current or future service date.');
        await repo.update(c,s,p.tag,p.version,{due,frequency:v.frequency||null});
        details={completed:v.completed?day:null,due,frequency:v.frequency};
      }
      await repo.event(c,s,actor,p.tag,p.version+1,action,{...details,note:p.note});
      await log({tag:p.tag,version:p.version+1});
      return {saved:true};
    }
    if(action==='rounds'){
      await log({page});
      return {rows:await repo.rounds(c,s,page,access.inventory)};
    }
    if(action==='start'){
      const p=z.object({label,inventory:z.boolean()}).parse(body);
      if(p.inventory&&!access.inventory)deny();
      const round=await repo.start(c,s,actor,p.label,p.inventory);
      await log({round});
      return {id:round};
    }
    const p=z.object({id,exceptions:z.boolean().default(false)}).parse(body);
    const round=await repo.round(c,s,p.id,access.inventory);
    if(action==='report'){
      await log({round:p.id,page});
      return {round,...await repo.report(c,s,p.id,q,page,p.exceptions)};
    }
    if(action==='observe'){
      const v=observation.parse(body);
      await repo.observe(c,s,actor,v);
      await log({round:p.id,kind:v.kind,code:v.code});
    }else{
      await repo.finish(c,s,actor,p.id);
      await log({round:p.id});
    }
    return {saved:true};
  });
}
