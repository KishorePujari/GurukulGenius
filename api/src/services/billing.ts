import { z } from 'zod';
import { transaction,SetupConflict } from '../repositories/onboarding.js';
import { dueSchools,generate,outstanding,reconcile,reserve,saveRates,summary } from '../repositories/billing.js';
import { canLicense } from './licenses.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

const money = z.number().int().min(0).max(1000000000);
const school = z.object({institutionId:z.string().uuid()});
const rates = school.extend({version:z.number().int().nonnegative(),contractVersion:z.number().int().positive(),
  enabled:z.boolean(),setup:money,student:money,annual:money}).strict();
export type Rates = z.infer<typeof rates>;
export type Payment = {reference:string;provider:string|null;amount:number};

export function paymentMode(e:NodeJS.ProcessEnv=process.env) {
  if (!e.RAZORPAY_KEY_SECRET) return 'disabled';
  if (e.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) return 'test';
  if (e.DEPLOY_ENV==='staging') return 'disabled';
  return e.RAZORPAY_KEY_ID?.startsWith('rzp_live_') && e.BILLING_ALLOW_LIVE==='true'?'live':'disabled';
}

export function verifyLink(p:Payment,value:unknown) {
  const link = z.object({id:z.string().regex(/^plink_[a-zA-Z0-9]+$/),amount:z.number().int(),amount_paid:z.number().int(),
    payments:z.array(z.object({payment_id:z.string(),status:z.string().optional()})).nullish().catch(null),
    currency:z.literal('INR'),reference_id:z.string(),status:z.enum(['created','paid','expired','cancelled','partially_paid']),
    short_url:z.string().url().regex(/^https:\/\/(rzp\.io|rzp\.ly|razorpay\.com)\//)}).safeParse(value);
  if (!link.success || link.data.reference_id!==p.reference || link.data.amount!==p.amount ||
    (p.provider && p.provider!==link.data.id) || (link.data.status==='paid' && link.data.amount_paid!==p.amount)) {
    throw new SetupConflict('Payment response did not match the bill. No payment recorded.');
  }
  return link.data;
}

async function resolvePayment(p:Payment) {
  return resolveLink(p,process.env.RAZORPAY_KEY_ID!,process.env.RAZORPAY_KEY_SECRET!,'Gurukul Genius subscription');
}

export async function resolveLink(p:Payment,key:string,secret:string,description:string,expires?:number,create?:true):Promise<ReturnType<typeof verifyLink>>;
export async function resolveLink(p:Payment,key:string,secret:string,description:string,expires:number,create:boolean):Promise<ReturnType<typeof verifyLink>|null>;
export async function resolveLink(p:Payment,key:string,secret:string,description:string,expires?:number,create=true) {
  if (!Number.isSafeInteger(p.amount) || p.amount<100) throw new SetupConflict('Check the payment amount.');
  const authorization = 'Basic '+Buffer.from(key+':'+secret).toString('base64');
  async function request(path:string,body?:object) {
    const response = await fetch('https://api.razorpay.com/v1/payment_links'+path,{
      headers:{Authorization:authorization,'Content-Type':'application/json'},method:body?'POST':'GET',
      redirect:'error',signal:AbortSignal.timeout(5000),body:body?JSON.stringify(body):undefined
    });
    if (!response.ok) throw new SetupConflict('Payment provider unavailable. Check credentials and retry.');
    return response.json();
  }
  if (p.provider) return verifyLink(p,await request('/'+encodeURIComponent(p.provider)));
  // Recover the provider result if the previous request completed but the API lost its response.
  const result = await request('?reference_id='+encodeURIComponent(p.reference));
  if (!Array.isArray(result.payment_links) || result.payment_links.length>1) throw new SetupConflict('Check the provider reference.');
  if (!result.payment_links.length && !create) return null;
  return verifyLink(p,result.payment_links[0] || await request('',{
    amount:p.amount,currency:'INR',reference_id:p.reference,description,expire_by:expires,
    accept_partial:false,notify:{email:false,sms:false}
  }));
}

export async function billing(actor:TenantAccessProfile,action:string,data:unknown) {
  if (!canLicense(actor)) throw new SetupConflict('License permission required.');
  const {institutionId:id}=school.parse(data);
  const mode=paymentMode();
  if (action==='rates') {
    const input=rates.parse(data);
    await transaction(c=>saveRates(c,actor,input));
  } else if (action==='generate') {
    if (!await transaction(c=>generate(c,id,actor))) throw new SetupConflict('Already billed this month or not an enabled, live, current subscription.');
  } else if (action==='checkout') {
    const {bill,expectedMode}=school.extend({bill:z.string().uuid(),expectedMode:z.enum(['test','live'])}).strict().parse(data);
    if (mode!==expectedMode) throw new SetupConflict('Payment mode changed. Refresh before continuing.');
    await transaction(c=>reserve(c,id,bill,mode,actor));
    await transaction(c=>reconcile(c,id,bill,mode,resolvePayment));
  }
  return summary(id,mode);
}

export async function runBilling() {
  const mode=paymentMode();
  for (const row of await dueSchools()) {
    try { await transaction(c=>generate(c,row.id)); }
    catch { console.error('subscription_generation_failed',{school:row.id}); }
  }
  if (mode==='disabled') return;
  for (const row of await outstanding(mode)) {
    try { await transaction(c=>reconcile(c,row.school,row.bill,mode,resolvePayment)); }
    catch { console.error('subscription_payment_check_failed',{bill:row.bill}); }
  }
}
