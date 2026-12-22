import {resolveLink,type verifyLink} from './billing.js';
import {directory,lookup} from './fees-gateway-service.js';
import {destination} from './payment-routes.js';
import {rules} from '../repositories/payment-routes.js';
import {apply,due,type Intent} from '../repositories/giving-payments.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Scope} from '../repositories/enrollment.js';
import type {Client} from '../repositories/people-import.js';

export async function givingRoute(c:Client,s:Scope){
  return destination(await rules(c,s.institutionId,s.campusId),await directory(c,s.institutionId),[{name:'Giving'}]);
}

export function decision(link:ReturnType<typeof verifyLink>|null,mode:string):{status:string;payment?:string}{
  if(!link)return {status:'Expired'};
  if(link.status==='paid'){
    const captured=link.payments?.filter(x=>x.status==='captured');
    if(captured?.length!==1||!/^pay_[A-Za-z0-9]+$/.test(captured[0].payment_id))return {status:'Review'};
    return {status:mode==='live'?'Paid':'Test paid',payment:captured[0].payment_id};
  }
  if(link.amount_paid!==0||link.status==='partially_paid')return {status:'Review'};
  return {status:link.status==='cancelled'?'Cancelled':link.status==='expired'?'Expired':'Pending'};
}

export async function refreshGiving(p:Intent,checkout=false){
  if(p.status!=='Pending')return {status:p.status};
  const cfg=await lookup(p.institutionId,p.merchant);
  if(!cfg||cfg.mode!==p.mode||cfg.fingerprint!==p.fingerprint)throw new SetupConflict('Original payment account unavailable.');
  const expires=Math.floor(p.created.getTime()/1000)+1800;
  const now=Math.floor(Date.now()/1000);
  const link=await resolveLink({reference:p.id,amount:Number(p.amount),provider:p.provider},cfg.key,cfg.secret,
    'School contribution',expires,checkout&&expires-now>960);
  if(!link&&now<expires+120)return {status:'Pending'};
  const result=decision(link,p.mode);
  const status=await transaction(c=>apply(c,p,link?.id||null,result.status,result.payment));
  return {status,mode:p.mode,url:checkout&&status==='Pending'&&link?.status==='created'?link.short_url:undefined};
}

export async function runGivingPayments(){
  for(const intent of await due()){
    try{await refreshGiving(intent);}
    catch{
      console.error('giving_verification_failed',{id:intent.id});
      // After link expiry and the recovery window, keep the pledge locked for finance.
      if(Date.now()-intent.created.getTime()>32*60000){
        await transaction(c=>apply(c,intent,intent.provider,'Review'))
          .catch(()=>console.error('giving_review_failed',{id:intent.id}));
      }
    }
  }
}
