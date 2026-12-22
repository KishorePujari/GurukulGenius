import {z} from 'zod';
import {lookup} from './fees-gateway-service.js';
import {resolveLink} from './billing.js';
import {decision} from './giving-payments.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {due,record,type Checkout,type Update} from '../repositories/public-giving.js';

const hosted=z.string().url().regex(/^https:\/\/(rzp\.io|rzp\.ly|razorpay\.com)\//);
const terminal=['cancelled','expired','completed'];
export function installments(p:Checkout,subscription:unknown,invoices:unknown):Update{
  const sub=z.object({id:z.literal(p.provider!),plan_id:z.literal(p.plan!),total_count:z.literal(p.cycles),
    quantity:z.literal(1),paid_count:z.number().int().min(0).max(p.cycles),status:z.string()}).parse(subscription);
  const {items}=z.object({items:z.array(z.object({status:z.string()}).passthrough())}).parse(invoices);
  const payments=items.filter(x=>x.status==='paid').map(item=>{
    const v=z.object({id:z.string().regex(/^inv_[a-zA-Z0-9]+$/),subscription_id:z.literal(sub.id),
      payment_id:z.string().regex(/^pay_[a-zA-Z0-9]+$/),currency:z.literal('INR'),
      amount:z.literal(Number(p.amount)),amount_paid:z.literal(Number(p.amount))}).parse(item);
    return {payment:v.payment_id,source:v.id};
  });
  if(payments.length>sub.paid_count||new Set(payments.map(x=>x.payment)).size!==payments.length)
    throw new SetupConflict('Check subscription invoices.');
  return {provider:sub.id,state:sub.status,payments,done:terminal.includes(sub.status)&&payments.length===sub.paid_count};
}
export async function sync(p:Checkout,action:'start'|'check'|'cancel'='check'){
  const cfg=await lookup(p.institutionId,p.merchant);
  if(!cfg||cfg.fingerprint!==p.fingerprint||cfg.mode!==p.mode)throw new SetupConflict('Payment account unavailable.');
  const expires=Math.floor(p.created.getTime()/1000)+1800;
  const amount=Number(p.amount);
  async function call(path:string,body?:object){
    const res=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',redirect:'error',
      headers:{Authorization:'Basic '+Buffer.from(cfg!.key+':'+cfg!.secret).toString('base64'),'Content-Type':'application/json'},
      signal:AbortSignal.timeout(6500),body:body?JSON.stringify(body):undefined});
    if(!res.ok)throw new SetupConflict('Gateway unavailable. Check your payment again shortly.');
    return res.json();
  }
  let result:Update;
  if(p.cycles===1){
    const link=await resolveLink({reference:p.id,amount,provider:p.provider},cfg.key,cfg.secret,'School contribution',expires,action==='start');
    if(!link&&Date.now()/1000<expires+120)return;
    const {status,payment}=decision(link,p.mode);
    result={state:status,provider:link?.id||p.id,url:link?.short_url,done:!['Pending','Review'].includes(status),
      payments:payment&&link?[{payment,source:link.id}]:[]};
  }else if(!p.provider){
    // Never create another mandate on network retries. Only the first caller can initiate it.
    if(action!=='start'){
      if(Date.now()/1000<expires+120)return;
      result={state:'expired',provider:p.id,done:true,payments:[]};
    }else{
      const plan=z.object({id:z.string().regex(/^plan_[a-zA-Z0-9]+$/)}).parse(await call('plans',{
        period:'monthly',interval:1,item:{name:'Monthly school contribution',currency:'INR',amount}}));
      const sub=z.object({id:z.string().regex(/^sub_[a-zA-Z0-9]+$/),plan_id:z.literal(plan.id),short_url:hosted,
        total_count:z.literal(p.cycles),status:z.literal('created')}).parse(await call('subscriptions',{
          plan_id:plan.id,quantity:1,total_count:p.cycles,customer_notify:true,expire_by:expires,notes:{checkout:p.id}}));
      result={state:sub.status,provider:sub.id,plan:plan.id,url:sub.short_url,done:false,payments:[]};
    }
  }else{
    const path='subscriptions/'+encodeURIComponent(p.provider);
    const sub=action==='cancel'?await call(path+'/cancel',{cancel_at_cycle_end:false}):await call(path);
    const invoices=await call('invoices?count=100&subscription_id='+encodeURIComponent(p.provider));
    result=installments(p,sub,invoices);
  }
  await transaction(c=>record(c,p,result));
}
export async function runPublicGiving(){
  for(const p of await due()){
    try{await sync(p);}
    catch{console.error('public_giving_check_failed',{id:p.id});}
  }
}
