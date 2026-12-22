import {Router} from 'express';
import {ZodError} from 'zod';
import {lms} from '../services/lms.js';
import {AccessDenied} from '../services/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';

export const lmsRouter=Router();
lmsRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const token=req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
    return res.json({ok:true,...await lms(token,req.params.action,req.body)});
  }catch(e){
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if(e instanceof AccessDenied)return fail(403,e.message);
    if(e instanceof SetupConflict)return fail(409,e.message);
    if(e instanceof ZodError)return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    const code=(e as {code?:string}).code;
    if(code==='23505')return fail(409,'Submission already recorded. Refresh and retry.');
    console.error('lms_action_failed',{code});
    return fail(503,'Learning unavailable. Refresh before retrying.');
  }
});
