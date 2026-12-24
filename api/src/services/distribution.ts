import {z} from 'zod';
import {createHash,randomUUID} from 'node:crypto';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {SetupConflict} from '../repositories/onboarding.js';
import * as repo from '../repositories/distribution.js';
import * as ops from '../repositories/store-operations.js';
import * as school from '../repositories/timetable.js';
import {sections} from '../repositories/special-collections.js';
import {lock,move} from '../repositories/procurement.js';
import {create} from '../repositories/fees.js';
import {scope,audit} from '../repositories/finance.js';
import {AccessDenied} from './timetable.js';
import {resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const sku=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,39}$/);
const quantity=z.number().int().min(1).max(1000);
const item=z.object({label:z.string().trim().min(2).max(60),category:z.enum(['Books','Uniforms','Shoes','Accessories','Other']),
  skus:z.array(sku).min(1).max(40),quantity});
export const kit=z.object({section:uuid,name:z.string().trim().min(2).max(55),
  items:z.array(item).min(1).max(30),fee:z.object({amount:z.number().int().min(100).max(100000000),due:z.string().date()}).optional()})
  .refine(k=>{const all=k.items.flatMap(i=>i.skus);return new Set(all).size===all.length;},'Use each SKU once.');
export type Kit=z.infer<typeof kit>;
type Line={sku:string;quantity:number};
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function progress(items:Kit['items'],history:Line[],lines:Line[]=[]){
  const allowed=new Set(items.flatMap(i=>i.skus));
  if(lines.some(l=>!allowed.has(l.sku))||new Set(lines.map(l=>l.sku)).size!==lines.length)
    throw new SetupConflict('Choose distinct items from this kit.');
  return items.map(i=>{
    const given=[...history,...lines].reduce((n,l)=>n+(i.skus.includes(l.sku)?l.quantity:0),0);
    if(given>i.quantity)throw new SetupConflict('Quantity exceeds remaining allocation for '+i.label);
    return {...i,given};
  });
}
export function returnLines(items:Kit['items'],history:Line[],p:Line&{replacement?:string;damaged:boolean}){
  const item=items.find(i=>i.skus.includes(p.sku));
  const held=history.reduce((n,x)=>x.sku===p.sku?n+x.quantity:n,0);
  if(!item||held<p.quantity)throw new SetupConflict('Return only units currently held in that size.');
  if(p.replacement&&(p.replacement===p.sku||!item.skus.includes(p.replacement)))
    throw new SetupConflict('Choose a different size from the same kit item.');
  const rows=[{sku:p.sku,delta:p.damaged?0:p.quantity,damaged:p.damaged?p.quantity:0}];
  if(p.replacement)rows.push({sku:p.replacement,delta:-p.quantity,damaged:0});
  return rows;
}
function deny():never{throw new AccessDenied('School Store access required for this selection.');}
export function rights(a:TenantAccessProfile){
  const has=(p:string)=>a.permissions.includes(p);
  if(!has('store.view')||a.disabledFeatures.has('SCHOOL_STORE'))deny();
  const vendor=a.roleCode==='VENDOR'||!!a.roleCodes?.includes('VENDOR');
  if(vendor&&(!has('store.fulfil')||!a.campusId||a.roleCode!=='VENDOR'))deny();
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const staff=!family&&!vendor;
  return {family,vendor,manage:staff&&has('store.manage'),distribute:vendor||staff&&has('store.distribute'),
    vendors:staff&&has('store.vendors'),returns:staff&&has('store.returns'),
    charge:staff&&has('store.manage')&&has('fees.plan.manage')&&!a.disabledFeatures.has('FEES_MANAGEMENT'),
    fees:!vendor&&has('fees.view')&&!a.disabledFeatures.has('FEES_MANAGEMENT')};
}
export async function distribution(token:string,raw:string,body:unknown,receipt?:Receipt){
  const action=z.enum(['schools','wards','options','read','create','preview','allocate','handover','return','vendor']).parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const s=['schools','wards','options'].includes(action)?null:z.object({institutionId:uuid,campusId:uuid,yearId:uuid}).parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,
    linkedStudentCampus:target&&action==='read'?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if(!auth.ok)deny();
  const a=auth.access,access=rights(a);
  if(action==='vendor'&&!access.vendors||action==='return'&&!access.returns)deny();
  if(access.vendor&&((target&&target!==a.tenantId)||(s&&s.campusId!==a.campusId)))deny();
  if(!target)return {schools:await school.schools(a),family:access.family};
  if(action==='wards')return {wards:await school.wards(target,a)};
  if(action==='handover'&&!access.distribute||['create','preview','allocate'].includes(action)&&!access.manage)deny();
  const student=access.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if(student&&!(await school.wards(target,a)).some(w=>w.studentId===student&&(!s||w.campusId===s.campusId)))deny();
  const options=await school.options(target,a,student);
  if(access.vendor)options.campuses=options.campuses.filter((r:{id:string})=>r.id===a.campusId);
  if(!s)return options;
  const enabled=async(featureCode:string)=>(await resolveFeatureFlag({...s,featureCode})).isEnabled;
  if(!options.campuses.some((x:{id:string})=>x.id===s.campusId)||!options.years.some((x:{id:string})=>x.id===s.yearId)||
    !await enabled('SCHOOL_STORE'))deny();
  if(!await enabled('FEES_MANAGEMENT'))access.charge=access.fees=false;
  const write=['create','allocate','handover','return','vendor'].includes(action);
  const notify=write&&action!=='create'&&await enabled('NOTIFICATIONS_CENTER');
  return workflowTransaction(receipt,a,async c=>{
    await scope(c,target,write);
    await lock(c,s,write);
    const record=(details:object)=>audit(c,target,a,'distribution_'+action,{campus:s.campusId,year:s.yearId,...details});
    const allowed=access.vendor?await ops.assigned(c,s,a.profileId):undefined;
    if(action==='vendor'){
      const p=z.object({kit:uuid,vendor:uuid.nullable()}).parse(body);
      await ops.grant(c,s,a.profileId,p.kit,p.vendor);
      await record(p);
      return {saved:true};
    }
    if(action==='read'){
      const p=z.object({kit:uuid.optional(),q:z.string().trim().max(80).default(''),page:z.number().int().min(0).max(100000).default(0)}).parse(body);
      const rows=await repo.allocations(c,s,{...p,student,allowed});
      const codes=new Set<string>();
      for(const r of rows){
        r.items=progress(r.items,r.history);
        r.version=hash(r.history);
        for(const i of r.items)for(const code of i.skus)codes.add(code);
      }
      if(access.family)return {access,rows};
      const stock=await repo.available(c,s,[...codes]);
      if(access.vendor){
        for(const r of rows){delete r.student;delete r.charged;delete r.section;delete r.admission;}
        await record({count:rows.length});
        return {access,rows,kits:[],sections:[],stock:stock.map((x:{stock:string})=>({...x,stock:Number(x.stock)>0?1:0}))};
      }
      return {access,rows,kits:await repo.kits(c,s),sections:await sections(c,s),stock,
        vendors:access.vendors?await ops.vendors(c,s):[]};
    }
    if(action==='return'){
      const p=z.object({id:uuid,version:z.string().length(64),sku,quantity,replacement:sku.optional(),
        damaged:z.boolean(),reason:z.string().trim().min(3).max(100)}).parse(body);
      const [r]=await repo.allocations(c,s,{id:p.id});
      if(!r||hash(r.history)!==p.version)throw new SetupConflict('Collection changed. Refresh first.');
      const changes=returnLines(r.items,r.history,p);
      const ref=await ops.record(c,s,a.profileId,p.replacement?'Exchange':'Return',p.reason,changes);
      await repo.log(c,s,a.profileId,r.id,ref);
      if(notify)await repo.notify(c,s,[r.student],'A return or exchange was recorded. Check School Store.');
      await record({ref,allocation:r.id});
      return {saved:true};
    }
    if(action==='handover'){
      const p=z.object({id:uuid,version:z.string().length(64),lines:z.array(z.object({sku,quantity})).min(1).max(30)}).parse(body);
      const [r]=await repo.allocations(c,s,{id:p.id,allowed});
      if(!r||hash(r.history)!==p.version)throw new SetupConflict('Allocation changed. Refresh before distribution.');
      const done=progress(r.items,r.history,p.lines).every(i=>i.given===i.quantity);
      const ref='KIT-'+randomUUID().toUpperCase();
      await move(c,s,a.profileId,{ref,purpose:'School Store handover',lines:p.lines});
      await repo.log(c,s,a.profileId,r.id,ref);
      if(notify)await repo.notify(c,s,[r.student],done?'Kit collection completed.':'Partial kit collection recorded.');
      await record({ref,allocation:r.id});
      return {done};
    }
    const classes=await sections(c,s);
    if(action==='create'){
      const p=kit.parse(body);
      if(!classes.some((x:{id:string})=>x.id===p.section)||p.fee&&!access.charge)deny();
      if(p.fee&&p.fee.due<new Date(Date.now()+19800000).toISOString().slice(0,10))throw new SetupConflict('Choose today or a later due date.');
      const plan=p.fee?await create(c,s,a.profileId,'Kit '+p.name+' '+randomUUID().slice(0,8),p.fee.due,[{name:'School Store',amount:p.fee.amount}]):null;
      const id=await repo.create(c,s,a.profileId,p,plan);
      await record({id,plan});
      return {id};
    }
    const p=z.object({kit:uuid,student:uuid.optional(),version:z.string().length(64).optional()}).parse(body);
    const [k]=await repo.kits(c,s,p.kit);
    if(!k||!classes.some((x:{id:string})=>x.id===k.section)||k.plan&&!access.charge)deny();
    const roster=await repo.roster(c,s,k.section,k.id,p.student);
    const ids=roster.map(r=>r.id);
    const version=hash([s,k.id,k.total,ids]);
    if(action==='preview')return {roster,version,total:String(BigInt(k.total||0)*BigInt(ids.length))};
    if(!ids.length||version!==p.version)throw new SetupConflict('Roster changed or already allocated. Preview again.');
    await repo.allocate(c,s,a.profileId,k.id,ids,k.plan);
    if(notify)await repo.notify(c,s,ids,'A kit has been assigned. Open School Store for details.');
    await record({kit:k.id,count:ids.length,plan:k.plan});
    return {count:ids.length};
  });
}
