import {createHmac,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import {apply,due,wake,type Intent} from '../repositories/fee-payments.js';
import {resolveLink} from './billing.js';

const credentials=z.object({key:z.string().regex(/^rzp_(test|live)_[a-zA-Z0-9]+$/),
  secret:z.string().min(1),webhook:z.string().min(16),allowLive:z.boolean().default(false)}).strict();
export function merchants(raw=process.env.FEE_RAZORPAY_SCHOOLS) {
  const result=new Map<string,z.infer<typeof credentials>&{mode:string}>();
  if (!raw) return result;
  try {
    for (const [id,value] of Object.entries(z.record(z.string().uuid(),credentials).parse(JSON.parse(raw)))) {
      const mode=value.key.startsWith('rzp_test_')?'test':'live';
      if (mode==='test'||value.allowLive) result.set(id,{...value,mode});
    }
  } catch { console.error('invalid_fee_merchant_configuration'); }
  return result;
}
export async function feeWebhook(school:string,raw:Buffer,signature:string) {
  const cfg=merchants().get(school);
  if (!cfg||!Buffer.isBuffer(raw)||!/^[a-f0-9]{64}$/.test(signature)||
    !timingSafeEqual(createHmac('sha256',cfg.webhook).update(raw).digest(),Buffer.from(signature,'hex'))) return false;
  const data=JSON.parse(raw.toString());
  const id=z.string().uuid().safeParse(data?.payload?.payment_link?.entity?.reference_id);
  if (id.success) await wake(school,cfg.mode,id.data);
  return true;
}

export async function refreshPayment(p:Intent,checkout=false) {
  const cfg=merchants().get(p.school);
  if (!cfg||cfg.mode!==p.mode) throw new SetupConflict('Payment configuration changed. Contact the fee office.');
  if (p.status!=='Pending') return {status:p.status};
  // A lost POST response must be recovered by reference, not a new intent.
  const expires=Math.floor(p.created.getTime()/1000)+1800;
  const now=Math.floor(Date.now()/1000);
  const link=await resolveLink({reference:p.id,amount:Number(p.amount),provider:p.provider},cfg.key,cfg.secret,
    'School fees',expires,checkout && expires-now>960);
  if (!link && now<expires+120) return {status:'Pending'};
  let status='Pending';
  if (!link) status='Expired';
  else if (link.status==='paid') status=p.mode==='test'?'Test paid':'Paid';
  else if (link.amount_paid!==0 || link.status==='partially_paid') status='Review';
  else if (link.status==='cancelled') status='Cancelled';
  else if (link.status==='expired') status='Expired';
  const saved=await transaction(c=>apply(c,p,link?.id||null,status));
  return {status:saved,url:checkout&&saved==='Pending'&&link?.status==='created'?link.short_url:undefined};
}

export async function runFeePayments() {
  for (const [school,cfg] of merchants()) {
    for (const intent of await due(school,cfg.mode)) {
      try { await refreshPayment(intent); }
      catch { console.error('fee_verification_failed',{id:intent.id}); }
    }
  }
}
