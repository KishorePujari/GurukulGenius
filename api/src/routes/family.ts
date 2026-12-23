import {Router} from 'express';
import {ZodError} from 'zod';
import {family} from '../services/family.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from '../services/timetable.js';

export const familyRouter=Router();
familyRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const result=await family(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...result});
  } catch (e) {
    const fail=(code:number,error:string)=>res.status(code).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if (code==='23505') return fail(409,'Conversation changed. Please refresh.');
    console.error('family_failed',{code});
    return fail(503,'Conversations temporarily unavailable.');
  }
});

