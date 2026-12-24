import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import {apply,due,wake,type Intent} from '../repositories/fee-payments.js';
import {catalog,dueScopes,pendingMerchant,read,type Merchant} from '../repositories/fee-credentials.js';
import type {Client} from '../repositories/people-import.js';
import {alias,open,vaultReady} from './fee-credentials.js';
export {alias};
import {resolveLink} from './billing.js';

const credentials=z.object({key:z.string().regex(/^rzp_(test|live)_[a-zA-Z0-9]+$/),
  secret:z.string().min(1),webhook:z.string().min(16),allowLive:z.boolean().default(false)}).strict();
export function merchants(raw=process.env.FEE_RAZORPAY_SCHOOLS) {
  const result=new Map<string,z.infer<typeof credentials>&{mode:string}>();
  if (!raw) return result;
  try {
    for (const [id,value] of Object.entries(z.record(z.string().uuid(),credentials).parse(JSON.parse(raw)))) {
      const mode=value.key.startsWith('rzp_test_')?'test':'live';
      if (mode==='test'||(value.allowLive&&process.env.DEPLOY_ENV!=='staging')) result.set(id,{...value,mode});
    }
  } catch { console.error('invalid_fee_merchant_configuration'); }
  return result;
}
export function accounts(){
  const result=new Map<string,Map<string,z.infer<typeof credentials>&{mode:string;fingerprint:string}>>();
  function add(school:string,name:string,value:z.infer<typeof credentials>){
    const mode=value.key.startsWith('rzp_test_')?'test':'live';
    if(mode==='live'&&(!value.allowLive||process.env.DEPLOY_ENV==='staging')) return;
    if(!result.has(school)) result.set(school,new Map());
    const fingerprint=createHash('sha256').update(value.key).digest('hex');
    result.get(school)!.set(name,{...value,mode,fingerprint});
  }
  for(const [school,value] of merchants()) add(school,'legacy',value);
  try {
    const schema=z.record(z.string().uuid(),z.record(alias.refine(v=>!['legacy','inherit','blocked'].includes(v)),credentials));
    const schools=schema.parse(JSON.parse(process.env.FEE_RAZORPAY_ACCOUNTS||'{}'));
    for(const [school,entries] of Object.entries(schools))
      for(const [name,value] of Object.entries(entries)) add(school,name,value);
  } catch {console.error('invalid_fee_account_configuration');}
  return result;
}
export type Directory=Map<string,{mode:string;fingerprint:string;suffix?:string}>;
export function directoryFor(school:string,rows:Merchant[]){
  const directory:Directory=new Map(accounts().get(school));
  for(const row of rows){
    if(directory.has(row.name)) throw new SetupConflict('Duplicate payment alias in deployment settings.');
    if(row.state==='Active'&&vaultReady()) directory.set(row.name,{mode:row.mode,fingerprint:row.fingerprint,suffix:row.suffix});
  }
  return directory;
}
export async function directory(c:Client,school:string){
  return directoryFor(school,await catalog(c,school));
}
export async function lookup(school:string,name:string){
  const env=accounts().get(school)?.get(name);
  if(env) return env;
  const data=await read(school,name);
  return data?open(school,name,data):undefined;
}
export async function feeWebhook(school:string,raw:Buffer,signature:string) {
  if(!z.string().uuid().safeParse(school).success||!Buffer.isBuffer(raw)||!/^[a-f0-9]{64}$/.test(signature)) return false;
  const data=JSON.parse(raw.toString());
  const id=z.string().uuid().safeParse(data?.payload?.payment_link?.entity?.reference_id);
  const valid=(secret:string)=>timingSafeEqual(createHmac('sha256',secret).update(raw).digest(),Buffer.from(signature,'hex'));
  if(!id.success) return [...(accounts().get(school)?.values()||[])].some(cfg=>valid(cfg.webhook));
  const name=await pendingMerchant(school,id.data);
  if(!name) return false;
  const cfg=await lookup(school,name);
  if(!cfg||!valid(cfg.webhook)) return false;
  await wake(school,cfg.mode,id.data,name);
  return true;
}

export async function refreshPayment(p:Intent,checkout=false) {
  const cfg=await lookup(p.school,p.merchant);
  if (!cfg||cfg.mode!==p.mode||(p.fingerprint&&cfg.fingerprint!==p.fingerprint))
    throw new SetupConflict('Payment configuration changed. Contact the fee office.');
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
  const paymentId=link?.payments?.length===1?link.payments[0].payment_id:undefined;
  const saved=await transaction(c=>apply(c,p,link?.id||null,status,paymentId));
  return {status:saved,url:checkout&&saved==='Pending'&&link?.status==='created'?link.short_url:undefined};
}

export async function runFeePayments() {
  for (const {school,mode} of await dueScopes()) {
    for (const intent of await due(school,mode)) {
      try { await refreshPayment(intent); }
      catch { console.error('fee_verification_failed',{id:intent.id}); }
    }
  }
}
