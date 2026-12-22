import {z} from 'zod';
import {transaction} from '../repositories/onboarding.js';
import {claim,finish,type Job} from '../repositories/fee-adjustments.js';
import {lookup} from './fees-gateway-service.js';
import {verifyLink} from './billing.js';

export async function verifyRefund(j:Pick<Job,'id'|'link'|'intent'|'total'|'payment'|'refund'|'amount'>,key:string,secret:string){
  const headers={Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')};
  async function call(path:string,body?:object){
    const res=await fetch('https://api.razorpay.com/v1/'+path,{
      redirect:'error',method:body?'POST':'GET',signal:AbortSignal.timeout(8000),
      headers:body?{...headers,'Content-Type':'application/json','X-Refund-Idempotency':j.id}:headers,
      body:body?JSON.stringify(body):undefined
    });
    if(!res.ok) throw Error('Refund verification unavailable');
    return res.json();
  }
  let id:string;
  if(j.link.startsWith('inv_')){
    const invoice=z.object({id:z.literal(j.link),payment_id:z.string().regex(/^pay_[A-Za-z0-9]+$/),
      status:z.literal('paid'),amount_paid:z.literal(Number(j.total)),currency:z.literal('INR')})
      .parse(await call('invoices/'+encodeURIComponent(j.link)));
    id=invoice.payment_id;
  }else{
    const link=await call('payment_links/'+encodeURIComponent(j.link));
    const checked=verifyLink({provider:j.link,reference:j.intent,amount:Number(j.total)},link);
    if(checked.status!=='paid') throw Error('Unpaid link');
    const [payment]=z.array(z.object({payment_id:z.string().regex(/^pay_[A-Za-z0-9]+$/)})).length(1).parse(link.payments);
    id=payment.payment_id;
  }
  if(j.payment&&id!==j.payment) throw Error('Payment changed');
  const result=j.refund?await call('refunds/'+encodeURIComponent(j.refund)):
    await call('payments/'+id+'/refund',{amount:Number(j.amount),receipt:j.id,speed:'normal'});
  const refund=z.object({payment_id:z.literal(id),amount:z.literal(Number(j.amount)),currency:z.literal('INR'),
    id:z.string().regex(/^rfnd_[a-zA-Z0-9]+$/),receipt:z.literal(j.id),status:z.enum(['processed','failed','pending'])}).parse(result);
  if(j.refund&&refund.id!==j.refund) throw Error('Reference changed');
  return {payment:id,refund:refund.id,status:refund.status};
}

export async function runRefunds(){
  if(process.env.FEE_ALLOW_LIVE_REFUNDS!=='true') return;
  for(let n=0;n<5;n++){
    const job=await claim();
    if(!job) return;
    try{
      const cfg=await lookup(job.institutionId,job.merchant);
      if(!cfg||cfg.mode!=='live'||cfg.fingerprint!==job.fingerprint) throw Error('Merchant unavailable');
      const result=await verifyRefund(job,cfg.key,cfg.secret);
      const state=result.status==='processed'?'Processed':result.status==='failed'?'Failed':'Processing';
      await transaction(c=>finish(c,job,state,result.payment,result.refund));
    }catch{
      console.error('refund_unverified',{job:job.id});
      if(job.attempts>=3) await transaction(c=>finish(c,job,'Review'));
    }
  }
}
