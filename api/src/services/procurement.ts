import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import * as repo from '../repositories/procurement.js';
import * as ops from '../repositories/store-operations.js';
import * as books from '../repositories/books.js';
import {schools} from '../repositories/timetable.js';
import {campuses} from '../repositories/people-import.js';
import {scope,audit} from '../repositories/finance.js';
import {AccessDenied} from './timetable.js';
import {resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';
import {categories} from './books.js';

const code=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,39}$/);
const label=z.string().trim().min(2).max(100).transform(v=>v.replace(/\s+/g,' '));
const qty=z.number().int().positive().max(1000000);
const amount=z.number().int().positive().max(999999999999);
const line=z.object({sku:code,quantity:qty});
const unique=(rows:{sku:string}[])=>new Set(rows.map(x=>x.sku)).size===rows.length;
export const purchase=z.object({po:code,vendor:label,purpose:label,category:categories,
  lines:z.array(line.extend({price:amount})).min(1).max(30).refine(unique,'Combine duplicate products.')})
  .refine(p=>p.lines.reduce((n,l)=>n+BigInt(l.quantity)*BigInt(l.price),0n)<=999999999999n,'Order exceeds bill limit.');
const movement=z.object({ref:code,po:code.optional(),purpose:label,
  lines:z.array(line).min(1).max(30).refine(unique,'Combine duplicate products.')});
export type Purchase=z.infer<typeof purchase>;
export type Movement=z.infer<typeof movement>;
const invoice=z.object({ref:code,bill:code.min(2).refine(v=>!v.startsWith('AUTO-')),day:z.string().date(),amount});
const actions=z.enum(['schools','campuses','read','product','order','review','receive','issue','invoice','damage','dispatch','accept','cancel']);
function deny():never{throw new AccessDenied('Procurement access required for this campus.');}
export function rights(a:TenantAccessProfile){
  const has=(key:string)=>a.permissions.includes('procurement.'+key);
  if(!has('view')||a.disabledFeatures.has('PROCUREMENT')||['PARENT','STUDENT','VENDOR'].includes(a.roleCode))deny();
  return {manage:has('manage'),approve:has('approve'),stock:has('stock'),damage:has('damage'),transfer:has('transfer'),
    invoice:has('invoice')&&['SUPER_ADMIN','CHAIRMAN_FOUNDER','COMPANY_CEO','COMPANY_ASSOCIATE'].includes(a.roleCode)
      &&!a.disabledFeatures.has('FEES_MANAGEMENT')&&a.permissions.includes('fees.books.manage')&&a.permissions.includes('fees.books.view')};
}
export function checkInvoice(r:{state:string|null;total:string}|undefined,value:number){
  if(!r||r.state&&r.state!=='Rejected'||BigInt(r.total)!==BigInt(value))
    throw new SetupConflict('Receipt already billed or invoice amount differs from accepted goods.');
}
export async function procurement(token:string,raw:string,body:unknown){
  const action=actions.parse(raw);
  const school=action==='schools'?undefined:z.object({institutionId:z.string().uuid()}).parse(body).institutionId;
  const campus=!school||action==='campuses'?undefined:z.object({campusId:z.string().uuid()}).parse(body).campusId;
  const result=await resolveTenantAccessFromToken({token,targetInstitutionId:school,targetCampusId:campus});
  if(!result.ok)deny();
  const a=result.access,access=rights(a);
  if(!school)return {schools:await schools(a)};
  const available=await campuses(school,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?a.profileId:undefined);
  if(!campus)return {campuses:available};
  const s={institutionId:school,campusId:campus};
  if(!available.some((r:{id:string})=>r.id===campus)||!(await resolveFeatureFlag({...s,featureCode:'PROCUREMENT'})).isEnabled)deny();
  if(access.invoice)access.invoice=(await resolveFeatureFlag({...s,featureCode:'FEES_MANAGEMENT'})).isEnabled;
  if(action!=='read'&&!(action==='damage'?access.damage:['dispatch','accept','cancel'].includes(action)?access.transfer:
    action==='invoice'?access.invoice:action==='review'?access.approve:
    ['receive','issue'].includes(action)?access.stock:access.manage))deny();
  return transaction(async c=>{
    await scope(c,school,action!=='read');
    await repo.lock(c,s,action!=='read');
    const details={campus,ref:'',billId:''};
    if(action==='read'){
      const p=z.object({tab:z.enum(['orders','stock','history','transfers']),page:z.number().int().min(0).max(100000),
        q:z.string().trim().max(80)}).parse(body);
      const rows=p.tab==='transfers'?await ops.transfers(c,s,p.page,p.q):await repo.list(c,s,p.tab,p.page,p.q,a.accountId);
      return {rows,access,categories:categories.options,destinations:access.transfer&&p.tab==='stock'?await ops.destinations(c,s):[]};
    }
    if(action==='damage'){
      const p=z.object({ref:code,sku:code,quantity:qty,reason:label,operation:z.enum(['Quarantine','Restore','Write off'])}).parse(body);
      details.ref=await ops.record(c,s,a.profileId,p.operation,p.reason,[{sku:p.sku,
        delta:p.operation==='Write off'?0:p.operation==='Restore'?p.quantity:-p.quantity,
        damaged:p.operation==='Quarantine'?p.quantity:-p.quantity}],p.ref);
    }else if(action==='dispatch'){
      const p=z.object({destination:z.string().uuid(),ref:code,sku:code,quantity:qty,reason:label}).parse(body);
      if(!(await resolveFeatureFlag({institutionId:school,campusId:p.destination,featureCode:'PROCUREMENT'})).isEnabled)deny();
      await ops.dispatch(c,s,a.profileId,p);
      details.ref=p.ref;
    }else if(action==='accept'||action==='cancel'){
      details.ref=z.object({ref:code}).parse(body).ref;
      await ops.resolve(c,s,a.profileId,details.ref,action==='accept');
    }else if(action==='product'){
      const p=z.object({sku:code,name:label,unit:z.string().trim().min(1).max(20),minimum:qty.or(z.literal(0))}).parse(body);
      await repo.product(c,s,a.profileId,p);
      details.ref=p.sku;
    }else if(action==='order'){
      const p=purchase.parse(body);
      await repo.order(c,s,a.profileId,a.accountId,p);
      details.ref=p.po;
    }else if(action==='review'){
      const p=z.object({po:code,decision:z.enum(['Approved','Rejected']),reason:label}).parse(body);
      await repo.review(c,s,a.profileId,a.accountId,p);
      details.ref=p.po;
    }else if(action==='issue'||action==='receive'){
      const p=movement.parse(body);
      if((action==='receive')!==!!p.po)throw new SetupConflict('Only receipts require a purchase order.');
      await repo.move(c,s,a.profileId,p);
      details.ref=p.ref;
    }else{
      const p=invoice.parse(body);
      const r=await repo.match(c,s,p.ref);
      checkInvoice(r,p.amount);
      if(p.day>new Date(Date.now()+19800000).toISOString().slice(0,10))throw new SetupConflict('Future invoice date.');
      details.billId=await books.create(c,{...s,month:p.day.slice(0,7)},a.profileId,a.accountId,
        {...p,vendor:r.vendor,category:r.category,purpose:'PO '+r.po+' / Receipt '+p.ref});
      await repo.link(c,s,p.ref,details.billId);
      details.ref=p.ref;
    }
    await audit(c,school,a,'store_'+action,details);
    return {saved:true};
  });
}
