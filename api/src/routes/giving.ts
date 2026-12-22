import {Router} from 'express';
import {createSimpleRateLimiter} from '../middleware/rate-limit.js';
import {ZodError} from 'zod';
import {giving} from '../services/giving.js';
import {receiptPdf,utilizationPdf} from '../services/giving-pdf.js';
import {AccessDenied} from '../services/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';

export const givingRouter=Router();
givingRouter.post(['/checkout','/check'],createSimpleRateLimiter({bucketKey:'giving-checkout',windowMs:60000,maxHits:30}));
givingRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const token=req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
    const pdf=req.params.action==='pdf';
    const result=await giving(token,pdf?'receipt':req.params.action,req.body);
    if('certificate' in result&&result.certificate)return res.attachment(result.certificate.number+'.pdf').send(await utilizationPdf(result.certificate));
    if(pdf&&'receipt' in result){
      const file=await receiptPdf(result.receipt);
      return res.attachment(result.receipt.number+'.pdf').send(file);
    }
    return res.json({ok:true,...result});
  }catch(e){
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if(e instanceof AccessDenied)return fail(403,e.message);
    if(e instanceof SetupConflict)return fail(409,e.message);
    if(e instanceof ZodError)return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    const code=(e as {code?:string}).code;
    if(code==='P6100')return fail(409,'Financial year closed. Contact finance before retrying.');
    if(code==='23505')return fail(409,'Duplicate campaign, donor or receipt reference, or a pledge is already open.');
    console.error('giving_action_failed',{code});
    return fail(503,'Giving unavailable. Refresh before retrying.');
  }
});
