import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import {lock} from '../repositories/enrollment.js';
import * as repo from '../repositories/fees.js';
import * as school from '../repositories/timetable.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';

import * as payments from '../repositories/fee-payments.js';
import {directory as merchantDirectory,refreshPayment} from './fees-gateway-service.js';
import {destination} from './payment-routes.js';
import {rules as paymentRules} from '../repositories/payment-routes.js';
import {schedule,splitPlan} from './fee-schedule.js';
import {summary} from '../repositories/fee-reports.js';
import {report} from './fee-reports.js';
import {actions as specials,special,specialRights} from './special-collections.js';
import {bulkAction,familyAction,checkAmount} from './fee-batches.js';
import * as ledger from '../repositories/fee-adjustments.js';
import {randomUUID} from 'node:crypto';
const actions=z.enum(['schools','options','wards','list','students','plan','issue','collect','receipts','request','review','refund','reconcile','checkout','check','report','export','bulkOptions','bulkPreview','bulkIssue','family','familyCheckout','advance','credit','applyCredit','cancel','gatewayRefund','refundReview',...specials]);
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
    advance:!family&&has('credit.manage'),applyCredit:!family&&has('credit.manage'),cancel:!family&&has('cancel'),
    refundReview:!family&&has('refund.approve'),gatewayRefund:!family&&has('refund')&&process.env.FEE_ALLOW_LIVE_REFUNDS==='true',
    refund:!family&&has('refund'),reconcile:!family&&has('reconcile'),
    report:!family&&has('report.view'),export:!family&&has('report.view')&&has('report.export')};
  if (a.disabledFeatures.has('FEES_MANAGEMENT')||!(has('view')||!family&&(has('manage')||manage||collect||Object.values(extra).some(Boolean)))) deny();
  if (action in extra&&!extra[action as keyof typeof extra]) deny();
  if(action==='credit'&&!family&&!extra.advance||action==='students'&&!manage&&!extra.advance) deny();
  if (['issue','plan'].includes(action)&&!manage||action==='collect'&&!collect) deny();
  const pay=a.roleCode==='PARENT'&&has('pay');
  if(action.startsWith('bulk')&&!manage||action.startsWith('family')&&!pay) deny();
  if (action==='checkout'&&!pay||action==='check'&&!pay&&!extra.reconcile) deny();
  return {family,manage,collect,pay,special:specialRights(a),remind:manage&&has('reminder.manage'),...extra};
}
export async function feeAction(c:Client,a:Actor,s:school.Scope,action:Action,body:unknown,notify=false) {
  const access=feeRights(a,action);
  const student=access.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  const wards=student?(await school.wards(s.institutionId,a,c)).filter(x=>x.campusId===s.campusId).map(x=>x.studentId):[];
  if(student&&!wards.includes(student)) deny();
  if (['advance','applyCredit','cancel','gatewayRefund','refundReview','issue','collect','plan','request','review','refund','reconcile','checkout','publishSpecial','consent','decline','bulkIssue','familyCheckout'].includes(action)) await lock(c,s);
  const year=await school.load(c,s);
  if(action.startsWith('bulk')) return bulkAction(c,s,a,action,body);
  if(action.startsWith('family')) return familyAction(c,s,a,wards,action,body);
  if(specials.some(x=>x===action)) return special(c,s,a,action,body,student,year,notify);
  const {q,page}=search.parse(body);
  let id:string;
  if(action==='credit'||action==='advance'){
    const target=student||z.object({student:uuid}).parse(body).student;
    if(!student&&!(await repo.students(c,s,'',target)).length) deny();
    if(action==='credit'){
      await repo.audit(c,s,a,'credit_view',target);
      return ledger.statement(c,s,target,page,!access.family);
    }
    const p=payment.omit({balance:true}).extend({note}).parse(body);
    if(/^(PLINK_|CREDIT-|VOID-)/.test(p.reference)) throw new SetupConflict('Reserved reference.');
    await ledger.checkReference(c,s,p.reference);
    id=await ledger.entry(c,s,target,a.profileId,'Advance',p.amount,p.method,p.reference,p.note);
    await repo.audit(c,s,a,action,id);
    return {id,outcome:'Advance recorded'};
  }
  if (action==='report'||action==='export') {
    const out=await report(c,s,body,action==='export');
    await repo.audit(c,s,a,action,s.yearId);
    return out;
  }
  if (action==='list') {
    const items=await repo.invoices(c,s,student,q,page);
    if(access.pay||access.reconcile){
      const rules=await paymentRules(c,s.institutionId,s.campusId);
      const directory=await merchantDirectory(c,s.institutionId);
      for(const item of items) item.mode=item.checkoutMode||destination(rules,directory,item.components)?.mode;
    }
    return {access,priorDues:await repo.priorDues(c,s,student),
      credit:student?await ledger.credit(c,s,student):undefined,summary:student?await summary(c,s,student):undefined,
      items:items.slice(0,25),more:items.length>25,plans:access.manage?await repo.plans(c,s):[]};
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
    if(item.transferred&&!['receipts','reconcile'].includes(action)) throw new SetupConflict('Balance transferred to another campus.');
    if(item.special&&!['receipts','reconcile','cancel','gatewayRefund','refundReview'].includes(action)) throw new SetupConflict('Use Special Collections for this invoice.');
    if(item.cancelled&&!['receipts','reconcile'].includes(action)) throw new SetupConflict('This invoice was cancelled.');
    if(item.refunding&&!['receipts','refundReview','reconcile'].includes(action)) throw new SetupConflict('Resolve the open refund first.');
    const balance=Number(item.balance);
    if(['cancel','applyCredit','gatewayRefund','refundReview','refund'].includes(action)&&(item.checkout||item.pending))
      throw new SetupConflict('Resolve outstanding checkouts and concession requests first.');
    if(action==='cancel'){
      const p=z.object({balance:z.number().int(),paid:z.number().int(),note}).parse(body);
      if(p.balance!==balance||p.paid!==Number(item.paid)||p.paid<0) throw new SetupConflict('Reload the invoice before cancelling.');
      await ledger.cancel(c,s,invoice,a.profileId,p.note);
      if(p.paid) await ledger.entry(c,s,item.student,a.profileId,'Cancellation',p.paid,'Credit','VOID-'+invoice,p.note,invoice);
      await repo.audit(c,s,a,action,invoice);
      return {id:invoice,outcome:'Invoice cancelled'};
    }
    if(action==='applyCredit'){
      const p=z.object({amount,balance:amount,credit:amount,note}).parse(body);
      const available=await ledger.credit(c,s,item.student);
      if(!item.enrolled||p.balance!==balance||p.credit!==available||p.amount>available||p.amount>balance)
        throw new SetupConflict('Check available credit and outstanding balance.');
      const ref='CREDIT-'+randomUUID();
      await ledger.entry(c,s,item.student,a.profileId,'Applied',-p.amount,'Credit',ref,p.note,invoice);
      id=await repo.collect(c,s,a.profileId,invoice,{method:'Credit',amount:p.amount,reference:ref});
      await repo.audit(c,s,a,action,id);
      return {id,outcome:'Credit applied'};
    }
    if(action==='refundReview'){
      const p=z.object({job:uuid,approve:z.boolean()}).parse(body);
      if(p.approve&&process.env.FEE_ALLOW_LIVE_REFUNDS!=='true') throw new SetupConflict('Live refunds disabled.');
      await ledger.review(c,s,invoice,p.job,a.profileId,a.accountId,p.approve);
      await repo.audit(c,s,a,p.approve?'refund_approved':'refund_rejected',p.job);
      return {id:p.job,outcome:p.approve?'Refund queued':'Refund rejected'};
    }
    if (action==='checkout'||action==='check') {
      const current=await payments.active(c,s,invoice);
      if (action==='check') return {intent:current};
      const expected=z.object({balance:z.number().int().min(100),amount:z.number().int().min(100).optional(),mode:z.enum(['test','live'])}).parse(body);
      const pay=expected.amount??expected.balance;
      checkAmount(pay,balance);
      if(item.combined) throw new SetupConflict('Resume this checkout from Family payment.');
      if (!item.enrolled||balance!==expected.balance)
        throw new SetupConflict('Payment settings or balance changed. Refresh the invoice.');
      if (current && (current.mode!==expected.mode||current.status==='Review'||Number(current.amount)!==pay))
        throw new SetupConflict('This payment needs review by the fee office.');
      if(current) return {intent:current};
      const route=destination(await paymentRules(c,s.institutionId,s.campusId),await merchantDirectory(c,s.institutionId),item.components);
      if(!route||route.mode!==expected.mode) throw new SetupConflict('No single valid payment account. Refresh or contact the fee office.');
      return {intent:await payments.reserve(c,s,invoice,pay,route.mode,a,route.merchant,route.fingerprint,balance)};
    }
    if (['collect','review','refund'].includes(action)&&item.checkout)
      throw new SetupConflict('Online payment in progress. Check payment status before changing the balance.');
    if (action==='collect') {
      const p=payment.parse(body);
      if (/^(PLINK_|CREDIT-|VOID-)/.test(p.reference)) throw new SetupConflict('Reserved payment reference.');
      await ledger.checkReference(c,s,p.reference);
      if (balance!==p.balance||p.amount>balance) throw new SetupConflict('Check outstanding balance and refresh.');
      id=await repo.collect(c,s,a.profileId,invoice,p);
    } else if (action==='request') {
      const p=z.object({amount,note}).parse(body);
      if (item.pending||p.amount>balance) throw new SetupConflict('Check the outstanding amount and pending requests.');
      id=await repo.request(c,s,invoice,a.profileId,p.amount,p.note);
    } else {
      const log=await repo.history(c,s,invoice,a.accountId,access.review,access.refund||access.reconcile);
      const receipts=await repo.receipts(c,s,invoice);
      if (action==='receipts') {
        const attempts=await payments.attempts(c,s,invoice);
        if(!access.reconcile) for(const attempt of attempts) delete attempt.merchant;
        return {receipts,...log,item,attempts,credit:access.applyCredit?await ledger.credit(c,s,item.student):undefined,
          jobs:await ledger.jobs(c,s,invoice,a.accountId,access.refund||access.refundReview)};
      }
      if(action==='gatewayRefund'){
        const p=z.object({receipt:uuid,amount:amount.min(100),note}).parse(body);
        const original=receipts.find((x:{id:string})=>x.id===p.receipt);
        const refunded=log.events.filter((x:{kind:string;receipt:string})=>x.kind==='Refund'&&x.receipt===p.receipt)
          .reduce((sum:number,x:{amount:string})=>sum+Number(x.amount),0);
        if(original?.method!=='Razorpay'||p.amount>Number(original.amount)-refunded||item.special&&p.amount!==Number(item.paid))
          throw new SetupConflict('Check the refundable amount. Events require a full refund.');
        id=await ledger.requestRefund(c,s,invoice,a.profileId,p);
        await repo.audit(c,s,a,action,id);
        return {id,outcome:'Refund awaiting approval'};
      }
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
          if(original.method==='Credit'||original.method==='Razorpay') throw new SetupConflict('Use the original payment channel.');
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
    linkedStudentCampus:target&&['credit','list','receipts','request','checkout','check','family','familyCheckout',...specials].includes(action)?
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
  const enabled=async(featureCode:string)=>(await resolveFeatureFlag({...s,featureCode})).isEnabled;
  if(specials.some(x=>x===action)&&!await enabled('CIRCULARS')) deny();
  const notify=action==='publishSpecial'&&await enabled('NOTIFICATIONS_CENTER')&&await enabled('COMMUNICATION_CIRCULAR');
  const out=await transaction(c=>feeAction(c,a,s,action,body,notify));
  if ('intent' in out) {
    if (!out.intent) return {status:'Updated'};
    try { return await refreshPayment(out.intent,action==='checkout'||action==='consent'||action==='familyCheckout'); }
    catch (error) {
      console.error('fee_status_unconfirmed',{id:out.intent.id});
      throw new SetupConflict('Payment not confirmed. If debited, do not pay again. Refresh and check status or contact the fee office.');
    }
  }
  return out;
}
