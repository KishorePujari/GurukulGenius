import {Router} from 'express';
import {ZodError} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import {publicAdmission} from '../services/admission-portal.js';

export const publicAdmissions=Router();
publicAdmissions.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const result=await publicAdmission(req.params.action,req.body);
    return res.json({ok:true,...result});
  }catch(e){
    if(e instanceof SetupConflict)return res.status(409).json({error:e.message});
    if(e instanceof ZodError)return res.status(400).json({error:'Check the form fields and try again.'});
    console.error('public_admission_failed',{code:(e as {code?:string}).code});
    return res.status(503).json({error:'Unable to complete the request. Check your application before retrying.'});
  }
});
