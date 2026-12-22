import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/timetable.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {issue,audit} from '../repositories/fees.js';
import {active,reserve} from '../repositories/fee-payments.js';
import {rules} from '../repositories/payment-routes.js';
import * as repo from '../repositories/special-collections.js';
import {destination} from './payment-routes.js';
import {directory} from './fees-gateway-service.js';

const uuid=z.string().uuid();
const publication=z.object({title:z.string().trim().min(3).max(80),category:z.string().trim().min(1).max(80),
  description:z.string().trim().min(5).max(2000),amount:z.number().int().min(100).max(100000000000),
  capacity:z.number().int().positive().max(100000),sections:z.array(uuid).max(500),
  event:z.string().date(),deadline:z.string().date()});
export type Publication=z.infer<typeof publication>;
export const actions=['special','publishSpecial','participants','consent','decline','registrationStatus'] as const;
export function specialRights(a:TenantAccessProfile){
  if(a.disabledFeatures.has('CIRCULARS')||a.disabledFeatures.has('FEES_MANAGEMENT')) return;
  const has=(key:string)=>a.permissions.includes(key);
  if(a.roleCode==='PARENT') return has('fees.view')&&has('circular.view')?'parent':undefined;
  if(a.roleCode!=='STUDENT'&&has('fees.plan.manage')&&has('circular.manage')) return 'manager';
}
export function checkSeat(row:{closed:boolean;status?:string;capacity:number;taken:number},accept:boolean){
  if(row.closed) throw new SetupConflict('Registration has closed.');
  if(['Confirmed','Reserved','Review','Cancelled by office'].includes(row.status||'')) throw new SetupConflict('Registration already exists. Refresh its status.');
  if(accept&&row.taken>=row.capacity) throw new SetupConflict('All seats are taken.');
}
export async function special(c:Client,s:Scope,a:TenantAccessProfile,action:string,body:unknown,student:string|undefined,
  year:{start:string;end:string},notify:boolean){
  const role=specialRights(a);
  if(!role||action!=='special'&&(role==='manager'?!['participants','publishSpecial'].includes(action):
    !['consent','decline','registrationStatus'].includes(action))) throw new AccessDenied('Special collections unavailable.');
  const manager=role==='manager';
  const {page}=z.object({page:z.number().int().min(1).max(100000).default(1)}).parse(body);
  const sections=manager?await repo.sections(c,s):[];
  const accounts=await directory(c,s.institutionId);
  const routes=await rules(c,s.institutionId,s.campusId);
  if(action==='publishSpecial'){
    const p=publication.parse(body);
    const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
    if(p.deadline<today||p.deadline<year.start||p.deadline>p.event||p.event>year.end)
      throw new SetupConflict('Choose a registration deadline from today through the event date within this academic year.');
    if(p.sections.some(id=>!sections.some((r:{id:string})=>r.id===id))) throw new AccessDenied('Invalid section.');
    const route=destination(routes,accounts,[{name:p.category}]);
    if(!route) throw new SetupConflict('Configure a payment account for this category first.');
    const result=await repo.publish(c,s,a.profileId,p,notify);
    await audit(c,s,a,action,result.id);
    return {...result,mode:route.mode};
  }
  const id=z.object({collection:action==='special'?uuid.optional():uuid}).parse(body).collection;
  if(action==='participants'&&id){
    const rows=await repo.roster(c,s,id,page);
    await audit(c,s,a,action,id);
    return {rows:rows.slice(0,50),more:rows.length>50};
  }
  const rows=await repo.list(c,s,student,id,page);
  if(action==='special') return {manager,sections,canPay:a.permissions.includes('fees.pay'),more:rows.length>25,
    rows:rows.slice(0,25).map((r:any)=>({...r,mode:r.status==='Reserved'?r.checkoutMode:destination(routes,accounts,r.components)?.mode}))};
  const row=rows[0];
  if(!student||!row||!id) throw new AccessDenied('Collection not available for this student.');
  if(action==='registrationStatus') return {intent:row.invoice?await active(c,s,row.invoice):undefined};
  const accept=action==='consent';
  if(accept&&!a.permissions.includes('fees.pay')) throw new AccessDenied('Payment permission required.');
  const route=destination(routes,accounts,row.components);
  if(accept){
    const expected=z.object({consent:z.literal(true),amount:z.number().int(),mode:z.enum(['test','live'])}).parse(body);
    if(expected.amount!==Number(row.amount)||expected.mode!==(row.status==='Reserved'?row.checkoutMode:route?.mode))
      throw new SetupConflict('Refresh the collection before accepting.');
    if(row.status==='Reserved') return {intent:await active(c,s,row.invoice)};
  }
  checkSeat(row,accept);
  const invoice=row.invoice||(accept?await issue(c,s,a.profileId,id,student,true):undefined);
  await repo.respond(c,s,a.profileId,id,student,accept,invoice);
  await audit(c,s,a,action,id);
  if(!accept) return {status:'Declined'};
  if(!route) throw new SetupConflict('No payment route available.');
  return {intent:await reserve(c,s,invoice,Number(row.amount),route.mode,a,route.merchant,route.fingerprint)};
}
