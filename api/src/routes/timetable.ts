import { Router } from 'express';
import {createSimpleRateLimiter} from '../middleware/rate-limit.js';
import { z } from 'zod';
import { timetable,AccessDenied } from '../services/timetable.js';
import { SetupConflict } from '../repositories/onboarding.js';

export const timetableRouter=Router();
timetableRouter.post('/generate',createSimpleRateLimiter({bucketKey:'timetable-generate',windowMs:60000,maxHits:20}));
timetableRouter.post('/recommend',createSimpleRateLimiter({bucketKey:'timetable-cover',windowMs:60000,maxHits:30}));
timetableRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const action=z.enum(['schools','options','wards','read','calendar','generate','recommend','save','publish','teacherHours']).parse(req.params.action);
    const result=await timetable(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',action,req.body);
    return res.json({ok:true,...result});
  } catch(error) {
    const fail=(status:number,message:string)=>res.status(status).json({ok:false,error:message});
    if (error instanceof z.ZodError) return fail(400,error.issues[0].path.join('.')+': '+error.issues[0].message);
    if (error instanceof AccessDenied) return fail(403,error.message);
    if (error instanceof SetupConflict) return fail(409,error.message);
    console.error('timetable_failed',{code:(error as {code?:string}).code});
    return fail(503,'Schedule unavailable. Refresh before trying again.');
  }
});
