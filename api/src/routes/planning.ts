import {Router} from 'express';
import {ZodError} from 'zod';
import {planning} from '../services/planning.js';
import {AccessDenied} from '../services/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';

export const planningRouter=Router();
planningRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const token=req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
    return res.json({ok:true,...await planning(token,req.params.action,req.body)});
  }catch(e){
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if(e instanceof AccessDenied)return fail(403,e.message);
    if(e instanceof SetupConflict)return fail(409,e.message);
    if(e instanceof ZodError)return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    const code=(e as {code?:string}).code;
    if(code==='23505'&&(e as {constraint?:string}).constraint==='observation_per_day')
      return fail(409,'You already recorded this area for this student and date.');
    if(code==='23505'&&(e as {constraint?:string}).constraint==='intervention_open_topic')
      return fail(409,'An active improvement plan already exists for this topic.');
    if(code==='23505'&&(e as {constraint?:string}).constraint==='planning_one_recovery')
      return fail(409,'A compensatory class already exists. Refresh to review it.');
    if(code==='23505')return fail(409,'Duplicate unit title or period conflict. Refresh and retry.');
    console.error('planning_action_failed',{code});
    return fail(503,'Academic planning unavailable. Refresh before retrying.');
  }
});
