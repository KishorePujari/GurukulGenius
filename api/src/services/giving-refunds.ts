import {verifyRefund} from './fee-refunds.js';
import {lookup} from './fees-gateway-service.js';
import {claim,finish} from '../repositories/giving-controls.js';
import {transaction} from '../repositories/onboarding.js';

export async function runGivingRefunds(){
  if(process.env.FEE_ALLOW_LIVE_REFUNDS!=='true')return;
  for(let i=0;i<5;i++){
    const job=await claim();
    if(!job)return;
    try{
      const cfg=await lookup(job.institutionId,job.merchant);
      if(cfg?.mode!=='live'||cfg.fingerprint!==job.fingerprint)throw Error('Original merchant unavailable');
      const result=await verifyRefund(job,cfg.key,cfg.secret);
      const state=result.status==='processed'?'Processed':result.status==='failed'?'Failed':'Processing';
      await transaction(c=>finish(c,job,state,result.refund));
    }catch{
      console.error('giving_refund_unverified',{id:job.id});
      if(job.attempts>=3)await transaction(c=>finish(c,job,'Review'));
    }
  }
}
