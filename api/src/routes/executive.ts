import {Router} from 'express';
import {ZodError} from 'zod';
import {executive} from '../services/executive.js';
import {AccessDenied} from '../services/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';

export const executiveRouter=Router();
executiveRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const token=req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
    return res.json({ok:true,...await executive(token,req.params.action,req.body)});
  }catch(e){
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if(e instanceof AccessDenied)return fail(403,e.message);
    if(e instanceof SetupConflict)return fail(409,e.message);
    if(e instanceof ZodError)return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    const code=(e as {code?:string}).code;
    console.error('executive_action_failed',{code});
    return fail(503,'Dashboard unavailable. Refresh before retrying.');
  }
});
