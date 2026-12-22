import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/timetable.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {bulk,family} from '../repositories/fee-batches.js';
import {sections} from '../repositories/special-collections.js';
import {audit} from '../repositories/fees.js';
import {active,reserve} from '../repositories/fee-payments.js';
import {rules} from '../repositories/payment-routes.js';
import {directory} from './fees-gateway-service.js';
import {destination} from './payment-routes.js';

const uuid=z.string().uuid().transform(x=>x.toLowerCase());
const amount=z.number().int().min(100).max(Number.MAX_SAFE_INTEGER);
export function checkAmount(payment:number,balance:number){
  if(!Number.isSafeInteger(payment)||payment<100||payment>balance||payment<balance&&balance-payment<100)
    throw new SetupConflict('Pay at least INR 1 and leave either zero or at least INR 1 outstanding.');
}
export const selection=z.object({mode:z.enum(['test','live']),items:z.array(z.object({invoice:uuid,amount,balance:amount}))
  .min(2).max(25).refine(rows=>new Set(rows.map(x=>x.invoice)).size===rows.length,'Choose distinct invoices.')});

export async function bulkAction(c:Client,s:Scope,a:TenantAccessProfile,action:string,body:unknown){
  const available=await sections(c,s);
  if(action==='bulkOptions') return {sections:available};
  const p=z.object({plan:uuid,sections:z.array(uuid).max(500),entireCampus:z.boolean()}).parse(body);
  if(p.entireCampus!==!p.sections.length||p.sections.some(id=>!available.some((x:{id:string})=>x.id===id)))
    throw new SetupConflict('Select valid sections or explicitly choose the entire campus.');
  const preview=await bulk(c,s,p.plan,p.sections);
  if(action==='bulkPreview') return {preview};
  const version=z.object({version:z.string().length(64)}).parse(body).version;
  if(!preview.invoices||preview.version!==version) throw new SetupConflict('Selection changed. Preview again before issuing.');
  const issued=await bulk(c,s,p.plan,p.sections,a.profileId);
  if(issued!==preview.invoices) throw new SetupConflict('Enrolment changed. Preview again.');
  await audit(c,s,a,'bulk_issue',p.plan);
  return {issued};
}

export async function familyAction(c:Client,s:Scope,a:TenantAccessProfile,wards:string[],action:string,body:unknown){
  const request=action==='familyCheckout'?selection.parse(body):null;
  const rows=await family(c,s,wards,request?.items.map(x=>x.invoice));
  const routes=await rules(c,s.institutionId,s.campusId);
  const accounts=await directory(c,s.institutionId);
  const routeFor=(r:typeof rows[number])=>destination(routes,accounts,r.components);
  if(!request){
    const groups=new Map<string,number>();
    return {rows:rows.map(r=>{
      const route=routeFor(r);
      const group=r.checkout?(r.checkout==='Pending'&&r.owner===a.profileId?r.groupId:null):route?.merchant;
      if(group&&!groups.has(group)) groups.set(group,groups.size+1);
      return {id:r.id,student:r.student,name:r.name,plan:r.plan,due:r.due,balance:r.balance,amount:r.amount,checkout:r.checkout,
        mode:r.mode||route?.mode,group:group?groups.get(group):null};
    })};
  }
  function conflict():never {throw new SetupConflict('Refresh family dues. Choose available invoices for the same payment account.');}
  if(rows.length!==request.items.length) conflict();
  const index=new Map(request.items.map(x=>[x.invoice,x]));
  for(const r of rows){
    const item=index.get(r.id);
    if(!item||item.balance!==Number(r.balance)) conflict();
    checkAmount(item.amount,item.balance);
  }
  const total=request.items.reduce((n,x)=>n+x.amount,0);
  if(!Number.isSafeInteger(total)) conflict();
  const first=rows[0];
  if(rows.some(x=>x.checkout)){
    if(rows.some(r=>r.checkout!=='Pending'||r.owner!==a.profileId||!r.groupId||r.groupId!==first.groupId||
      r.mode!==request.mode||Number(r.amount)!==index.get(r.id)!.amount)) conflict();
    const intent=await active(c,s,first.id);
    if(!intent||Number(intent.amount)!==total) conflict();
    return {intent};
  }
  const route=routeFor(first);
  if(!route||route.mode!==request.mode||rows.some(r=>routeFor(r)?.merchant!==route.merchant)) conflict();
  const [head,...others]=request.items;
  return {intent:await reserve(c,s,head.invoice,head.amount,route.mode,a,route.merchant,route.fingerprint,head.balance,others)};
}
