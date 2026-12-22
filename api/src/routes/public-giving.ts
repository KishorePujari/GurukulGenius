import {Router} from 'express';
import {ZodError} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import {publicGiving} from '../services/public-giving.js';
import {receiptPdf,utilizationPdf} from '../services/giving-pdf.js';

export const publicGivingRouter=Router();
publicGivingRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const op=req.params.action;
  if(!['campaign','start','status','cancel','pdf','certificate','impact'].includes(op))return res.sendStatus(404);
  try{
    const result=await publicGiving(op,req.body);
    if('certificate' in result&&result.certificate)return res.attachment(result.certificate.number+'.pdf').send(await utilizationPdf(result.certificate));
    if('receipt' in result)return res.attachment('receipt.pdf').send(await receiptPdf(result.receipt));
    return res.json({ok:true,...result});
  }catch(e){
    if(e instanceof SetupConflict)return res.status(409).json({error:e.message});
    if(e instanceof ZodError)return res.status(400).json({error:'Check your details and try again.'});
    console.error('public_giving_failed',{op,code:(e as {code?:string}).code});
    return res.status(503).json({error:'Unable to verify payment. Please check again before paying.'});
  }
});
