import {createHash} from 'node:crypto';
import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {lock} from '../repositories/enrollment.js';
import {readOnly} from '../repositories/support.js';
import {enabled} from './giving.js';
import {givingRoute} from './giving-payments.js';
import {sync} from './giving-subscriptions.js';
import {campaigns} from '../repositories/giving.js';
import {report} from './giving-utilization.js';
import {certificate} from '../repositories/giving-utilization.js';
import {receipt} from '../repositories/giving-payments.js';
import * as repo from '../repositories/public-giving.js';
import type {Client} from '../repositories/people-import.js';

const uuid=z.string().uuid();
const school=z.object({institutionId:uuid});
const page=school.extend({code:uuid});
const secret=z.string().regex(/^[0-9a-f]{64}$/).transform(v=>createHash('sha256').update(v).digest('hex'));
export const donation=page.extend({key:secret,mode:z.enum(['live','test']),amount:z.number().int().min(100).max(10000000),
  cycles:z.union([z.literal(1),z.literal(3),z.literal(6),z.literal(12)]),consent:z.literal(true),
  organization:z.string().trim().min(2).max(80).optional(),terms:z.string().trim().min(3).max(250).optional()}).strict();
function unavailable():never{throw new SetupConflict('This campaign or checkout is unavailable.');}
export async function campaign(c:Client,data:unknown,writing=false){
  const {institutionId,code}=page.parse(data);
  let row=await repo.resolve(c,institutionId,code);
  if(!row)unavailable();
  const s={institutionId,campusId:row.campusId};
  if(writing){
    await lock(c,s);
    row=await repo.resolve(c,institutionId,code);
    if(!row)unavailable();
  }else if(await readOnly(c,s))unavailable();
  for(const feature of ['GIVING','FEES_MANAGEMENT']){
    if(!(await enabled(c,institutionId,feature))(s.campusId))unavailable();
  }
  const route=await givingRoute(c,s);
  if(!route)unavailable();
  const {title,kind,purpose,goal,received,deadline,closed,restriction}=(await campaigns(c,s,row.id))[0];
  if(closed)unavailable();
  const info={title,kind,purpose,goal,received,deadline,restriction,school:row.school,campus:row.campus,monthly:row.monthly,mode:route.mode};
  return {info,route,s,id:row.id};
}
export async function publicGiving(action:string,data:unknown){
  if(action==='campaign')return transaction(async c=>(await campaign(c,data)).info);
  const {institutionId,key}=school.extend({key:secret}).parse(data);
  const read=async(c:Client)=>(await repo.find(c,institutionId,key))??unavailable();
  if(action==='start'){
    const v=donation.parse(data);
    const created=await transaction(async c=>{
      const {info,route,id,s}=await campaign(c,data,true);
      if(route.mode!==v.mode||v.cycles>1&&!info.monthly)unavailable();
      if(info.kind==='Sponsorship'?(!v.organization||!v.terms):!!(v.organization||v.terms))unavailable();
      return repo.start(c,s,id,key,v,route);
    });
    if(created)await sync(created,'start');
  }else{
    const p=await transaction(read);
    if(action==='impact'||action==='certificate'){
      return transaction(async c=>{
        if(!(await enabled(c,institutionId,'GIVING'))(p.campusId)||!(await repo.receipts(c,p)).length)unavailable();
        if(action==='impact')return {report:await report(c,p,(await campaigns(c,p,p.campaign))[0])};
        const id=z.object({certificate:uuid}).parse(data).certificate;
        return {certificate:await certificate(c,p,p.campaign,id)??unavailable()};
      });
    }
    if(action==='pdf'){
      const {pledge}=z.object({pledge:uuid}).parse(data);
      return transaction(async c=>{
        if(!(await repo.receipts(c,p)).some((r:{pledge:string})=>r.pledge===pledge))unavailable();
        return {receipt:await receipt(c,p,p.campaign,pledge,null)};
      });
    }
    if(action==='cancel'){
      if(p.cycles===1||!p.provider||!['active','authenticated','halted','pending','paused','created'].includes(p.state))unavailable();
      await sync(p,'cancel');
    }else if(action==='status'&&!['Paid','Test paid','Expired','Cancelled','expired','cancelled','completed'].includes(p.state)){
      await sync(p);
    }
  }
  return transaction(async c=>{
    const p=await read(c);
    return {state:p.state,cycles:p.cycles,amount:p.amount,mode:p.mode,
      url:['created','Pending'].includes(p.state)?p.url:undefined,receipts:await repo.receipts(c,p)};
  });
}
