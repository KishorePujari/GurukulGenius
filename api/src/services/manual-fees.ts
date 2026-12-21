import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import {lock} from '../repositories/enrollment.js';
import * as repo from '../repositories/fees.js';
import * as school from '../repositories/timetable.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';

import * as payments from '../repositories/fee-payments.js';
import {merchants,refreshPayment} from './fees-gateway-service.js';
import {schedule,splitPlan} from './fee-schedule.js';
import {summary} from '../repositories/fee-reports.js';
import {report} from './fee-reports.js';
const actions=z.enum(['schools','options','wards','list','students','plan','issue','collect','receipts','request','review','refund','reconcile','checkout','check','report','export']);
type Action=z.infer<typeof actions>;
const uuid=z.string().uuid(),label=z.string().trim().min(1).max(80);
const scope=z.object({institutionId:uuid,campusId:uuid,yearId:uuid});
const search=z.object({q:z.string().trim().max(80).default(''),page:z.number().int().min(1).max(100000).default(1)});
const amount=z.number().int().positive().max(100000000000);
const note=z.string().trim().min(3).max(200);
const reference=z.string().trim().toUpperCase().regex(/^[A-Z0-9./_-]{3,64}$/);
const plan=z.object({name:label,due:z.string().date(),components:z.array(z.object({name:label,amount})).min(1).max(30)});
const payment=z.object({amount,method:z.enum(['Cash','UPI','Bank']),reference,
  balance:z.number().int().positive()});
function deny():never { throw new AccessDenied('Fees unavailable for this account or selection.'); }
export function feeRights(a:Actor,action:Action) {
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const has=(p:string)=>a.permissions.includes('fees.'+p);
  const manage=!family&&has('plan.manage'),collect=!family&&has('collect');
  const extra={request:has('discount.request')&&a.roleCode!=='STUDENT',review:!family&&has('discount.review'),
    refund:!family&&has('refund'),reconcile:!family&&has('reconcile'),
    report:!family&&has('report.view'),export:!family&&has('report.view')&&has('report.export')};
  if (a.disabledFeatures.has('FEES_MANAGEMENT')||!(has('view')||!family&&(has('manage')||manage||collect||Object.values(extra).some(Boolean)))) deny();
  if (action in extra&&!extra[action as keyof typeof extra]) deny();
  if (['students','issue','plan'].includes(action)&&!manage||action==='collect'&&!collect) deny();
  const pay=a.roleCode==='PARENT'&&has('pay');
  if (action==='checkout'&&!pay||action==='check'&&!pay&&!extra.reconcile) deny();
  return {family,manage,collect,pay,remind:manage&&has('reminder.manage'),...extra};
}
export async function feeAction(c:Client,a:Actor,s:school.Scope,action:Action,body:unknown) {
  const access=feeRights(a,action);
  const student=access.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if (student&&!(await school.wards(s.institutionId,a,c)).some(x=>x.studentId===student&&x.campusId===s.campusId)) deny();
  if (['issue','collect','plan','request','review','refund','reconcile','checkout'].includes(action)) await lock(c,s);
  const year=await school.load(c,s);
  const {q,page}=search.parse(body);
  let id:string;
  if (action==='report'||action==='export') {
    const out=await report(c,s,body,action==='export');
    await repo.audit(c,s,a,action,s.yearId);
    return out;
  }
  if (action==='list') {
    const items=await repo.invoices(c,s,student,q,page);
    return {access,summary:student?await summary(c,s,student):undefined,
      mode:merchants().get(s.institutionId)?.mode,items:items.slice(0,25),more:items.length>25,plans:access.manage?await repo.plans(c,s):[]};
  }
  if (action==='students') return {students:await repo.students(c,s,q)};
  if (action==='plan') {
    const p=plan.parse(body);
    if (p.due<year.start||p.due>year.end) throw new SetupConflict('Due date must be inside this academic year.');
    const rules=schedule.parse(body);
    if (rules.remind&&!access.remind) deny();
    const parts=splitPlan(p.components,p.due,rules,year);
    id=await repo.create(c,s,a.profileId,p.name,p.due,p.components,rules);
    if (parts.length>1) for (const [index,part] of parts.entries()) {
      await repo.create(c,s,a.profileId,p.name+' ('+(index+1)+'/'+parts.length+')',part.due,part.components,rules,id);
    }
  } else if (action==='issue') {
    const data=z.object({plan:uuid,student:uuid}).parse(body);
    if (!(await repo.students(c,s,'',data.student)).length) deny();
    id=await repo.issue(c,s,a.profileId,data.plan,data.student);
  } else {
    const invoice=z.object({invoice:uuid}).parse(body).invoice;
    const item=(await repo.invoices(c,s,student,'',1,invoice))[0];
    if (!item) deny();
    const balance=Number(item.balance);
    if (action==='checkout'||action==='check') {
      const current=await payments.active(c,s,invoice);
      if (action==='check') return {intent:current};
      const expected=z.object({balance:z.number().int().min(100),mode:z.enum(['test','live'])}).parse(body);
      if (!item.enrolled||balance!==expected.balance||merchants().get(s.institutionId)?.mode!==expected.mode)
        throw new SetupConflict('Payment settings or balance changed. Refresh the invoice.');
      if (current && (current.mode!==expected.mode||current.status==='Review'||Number(current.amount)!==balance))
        throw new SetupConflict('This payment needs review by the fee office.');
      return {intent:current||await payments.reserve(c,s,invoice,balance,expected.mode,a)};
    }
    if (['collect','review','refund'].includes(action)&&item.checkout)
      throw new SetupConflict('Online payment in progress. Check payment status before changing the balance.');
    if (action==='collect') {
      const p=payment.parse(body);
      if (p.reference.startsWith('PLINK_')) throw new SetupConflict('Razorpay links are verified automatically. Check online payment status.');
      if (balance!==p.balance||p.amount>balance) throw new SetupConflict('Check outstanding balance and refresh.');
      id=await repo.collect(c,s,a.profileId,invoice,p);
    } else if (action==='request') {
      const p=z.object({amount,note}).parse(body);
      if (item.pending||p.amount>balance) throw new SetupConflict('Check the outstanding amount and pending requests.');
      id=await repo.request(c,s,invoice,a.profileId,p.amount,p.note);
    } else {
      const log=await repo.history(c,s,invoice,a.accountId,access.review,access.refund||access.reconcile);
      const receipts=await repo.receipts(c,s,invoice);
      if (action==='receipts') return {receipts,...log,item,attempts:await payments.attempts(c,s,invoice)};
      if (action==='review') {
        const p=z.object({request:uuid,decision:z.enum(['Approved','Rejected']),note}).parse(body);
        const pending=log.concessions.find((x:{id:string})=>x.id===p.request);
        if (!pending?.actionable) throw new SetupConflict('A different account must review an open request.');
        if (p.decision==='Approved'&&Number(pending.amount)>balance) throw new SetupConflict('Concession exceeds current dues. Reject and request a revised amount.');
        await repo.decide(c,s,invoice,a.profileId,p.request,p.decision,p.note);
        id=p.request;
      } else {
        if (action!=='refund'&&action!=='reconcile') deny();
        const p=z.object({receipt:uuid,amount,reference,note}).parse(body);
        const original=receipts.find((x:{id:string})=>x.id===p.receipt);
        if (!original) deny();
        const events=log.events.filter((x:{receipt:string})=>x.receipt===p.receipt);
        let kind:string;
        if (action==='refund') {
          const returned=events.reduce((n:number,x:{kind:string;amount:string})=>n+(x.kind==='Refund'?Number(x.amount):0),0);
          if (!item.enrolled||p.amount+returned>Number(original.amount)) throw new SetupConflict('Check enrolment and remaining refundable amount.');
          kind='Refund';
        } else {
          if (events.some((x:{kind:string})=>x.kind==='Matched')) throw new SetupConflict('Receipt already matched.');
          const ref=original.method==='Razorpay'?z.object({reference:z.string().trim()}).parse(body).reference:p.reference;
          p.reference=ref;
          kind=p.amount===Number(original.amount)&&ref===original.reference?'Matched':'Mismatch';
        }
        id=await repo.record(c,s,invoice,a.profileId,kind,p);
        await repo.audit(c,s,a,action,id);
        return {id,outcome:kind};
      }
    }
  }
  await repo.audit(c,s,a,action,id);
  return {id};
}
export async function fees(token:string,raw:string,body:unknown) {
  const action=actions.parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const s=['schools','options','wards'].includes(action)?undefined:scope.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,
    linkedStudentCampus:target&&['list','receipts','request','checkout','check'].includes(action)?
      async(a,id)=>(await school.wards(target,a)).some(x=>x.campusId===id):undefined});
  if (!auth.ok) deny();
  const a=auth.access;
  const access=feeRights(a,action);
  if (!target) return {schools:await school.schools(a)};
  if (action==='wards') return {wards:await school.wards(target,a)};
  const student=access.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  const options=await school.options(target,a,student);
  if (!s) return options;
  if (!options.campuses.some((x:{id:string})=>x.id===s.campusId)||!options.years.some((x:{id:string})=>x.id===s.yearId)||
    !(await resolveFeatureFlag({featureCode:'FEES_MANAGEMENT',institutionId:target,campusId:s.campusId})).isEnabled) deny();
  const out=await transaction(c=>feeAction(c,a,s,action,body));
  if ('intent' in out) {
    if (!out.intent) return {status:'Updated'};
    try { return await refreshPayment(out.intent,action==='checkout'); }
    catch (error) {
      console.error('fee_status_unconfirmed',{id:out.intent.id});
      throw new SetupConflict('Payment not confirmed. If debited, do not pay again. Refresh and check status or contact the fee office.');
    }
  }
  return out;
}
