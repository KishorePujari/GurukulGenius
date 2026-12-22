import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {schools} from '../repositories/timetable.js';
import {scope,audit} from '../repositories/finance.js';
import * as repo from '../repositories/books.js';
import * as accounting from './accounting.js';
import * as ledger from '../repositories/accounting.js';
import {AccessDenied} from './timetable.js';
import {resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';

export const categories=z.enum(['Rent','Utilities','Food','Supplies','Maintenance','Travel','Events','Subscriptions','Staff costs','Other']);
const ref=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{1,59}$/);
const amount=z.number().int().positive().max(999999999999);
const id=z.string().uuid();
const bill=z.object({vendor:z.string().trim().min(2).max(100).transform(v=>v.replace(/\s+/g,' ')),
  purpose:z.string().trim().min(3).max(240),bill:ref,amount,category:categories,day:z.string().date()});
const review=z.object({id,decision:z.enum(['Approved','Rejected']),reason:z.string().trim().min(3).max(240)});
const transfer=z.object({id:id.optional(),method:z.enum(['Bank','UPI','Cash','Petty cash']),reference:ref,amount,day:z.string().date()});
const budget=z.object({category:categories,amount});
const input=z.object({institutionId:id,campusId:id.nullable(),month:z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
  page:z.number().int().min(0).max(100000).default(0),filter:z.union([categories,z.literal('')]).default('')});
function deny():never{throw new AccessDenied('Expense books permission required.');}
export function rights(a:TenantAccessProfile){
  const has=(op:string)=>a.permissions.includes('fees.books.'+op);
  if(!has('view')||a.disabledFeatures.has('FEES_MANAGEMENT')||
    !['SUPER_ADMIN','CHAIRMAN_FOUNDER','COMPANY_CEO','COMPANY_ASSOCIATE'].includes(a.roleCode)) deny();
  return {manage:has('manage'),approve:has('approve')};
}
export function checkPayment(b:{amount:string;paid:string;state:string;day:string},value:number,day:string){
  if(b.state!=='Approved'||day<b.day||BigInt(value)>BigInt(b.amount)-BigInt(b.paid))
    throw new SetupConflict('Check approval, payment date and remaining bill amount.');
}
export function checkReview(b:{maker:string;state:string},actor:string){
  if(b.state!=='Pending'||b.maker===actor) throw new SetupConflict('A different user must review a pending bill.');
}
export async function books(token:string,raw:string,body:unknown){
  const action=z.enum(['schools','read','create','review','pay','fund','budget','schedule','stop','attach','document',
    'annual','export','close','reopen','backfill']).parse(raw);
  const s=action==='schools'?null:input.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:s?.institutionId,targetCampusId:s?.campusId||undefined});
  if(!auth.ok) deny();
  const a=auth.access,access=rights(a);
  if(!s) return {schools:await schools(a)};
  const school=s.institutionId,write=!['read','document','annual','export'].includes(action);
  const annual=['annual','export','close','reopen','backfill'].includes(action);
  const grants=accounting.grants(a);
  if(['attach','document'].includes(action)&&(!grants.documents||!s.campusId))deny();
  if(!(await resolveFeatureFlag({institutionId:school,campusId:s.campusId,featureCode:'FEES_MANAGEMENT'})).isEnabled) deny();
  if(write&&!annual&&(!s.campusId||!(action==='review'||action==='budget'?access.approve:access.manage))) deny();
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  function date(day:string){
    if(day>today||!day.startsWith(s!.month+'-')) throw new SetupConflict('Use a date in the selected month, no later than today (IST).');
  }
  return transaction(async c=>{
    await repo.consistent(c,write);
    await scope(c,school,write);
    const campuses=await repo.campuses(c,school);
    if(s.campusId&&!campuses.some(x=>x.id===s.campusId)) deny();
    const details={campus:s.campusId,month:s.month,id:'',amount:0,category:''};
    if(annual){
      const result=await accounting.annual(c,s,a,action,body);
      await audit(c,school,a,'books_'+action,details);
      return result;
    }
    if(['attach','document','schedule','stop'].includes(action)){
      details.id=z.object({id}).parse(body).id;
      if(action==='document'){
        await audit(c,school,a,'books_document',details);
        return ledger.document(c,s,details.id,accounting.documentKey());
      }
      if(action==='attach'){
        const f=accounting.evidence(body);
        await ledger.attach(c,s,details.id,a.profileId,f.mime,f.bytes,accounting.documentKey());
      }
      if(action==='schedule')await ledger.schedule(c,s,details.id,a.profileId,a.accountId);
      if(action==='stop')await ledger.stop(c,s,details.id);
    }else if(action==='create'){
      const p=bill.parse(body);
      if(p.bill.startsWith('AUTO-'))throw new SetupConflict('AUTO- is reserved for monthly schedules.');
      date(p.day);
      details.amount=p.amount;
      details.id=await repo.create(c,s,a.profileId,a.accountId,p);
    }else if(action==='review'){
      const p=review.parse(body);
      checkReview(await repo.bill(c,s,p.id),a.accountId);
      await repo.review(c,s,a.profileId,p);
      details.id=p.id;
      Object.assign(details,{decision:p.decision});
    }else if(action==='budget'){
      const p=budget.parse(body);
      details.amount=p.amount;
      details.category=p.category;
      await repo.budget(c,s,a.profileId,p);
    }else if(action==='fund'||action==='pay'){
      const p=transfer.parse(body);
      date(p.day);
      if(action==='fund'){
        if(p.id||!['Bank','Cash'].includes(p.method)) deny();
      }else{
        const b=await repo.bill(c,s,id.parse(p.id));
        checkPayment(b,p.amount,p.day);
        if(p.method==='Petty cash'&&BigInt(p.amount)>BigInt(await repo.available(c,s,p.day)))
          throw new SetupConflict('Insufficient petty cash on or after that date.');
      }
      details.amount=p.amount;
      details.id=await repo.transfer(c,s,a.profileId,p);
    }
    await audit(c,school,a,'books_'+action,details);
    if(write) return {saved:true,id:details.id};
    return {...await repo.read(c,s,s.page,a.accountId,s.filter),campuses,access:{...access,...grants},
      schedules:await ledger.schedules(c,s),categories:categories.options};
  });
}
