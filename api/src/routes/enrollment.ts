import {Router} from 'express';
import {ZodError} from 'zod';
import {enrollment} from '../services/enrollment.js';
import {AccessDenied} from '../services/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {ImportError} from '../services/import-workbook.js';
import {createSimpleRateLimiter} from '../middleware/rate-limit.js';

export const enrollmentRouter=Router();
enrollmentRouter.post('/:action',createSimpleRateLimiter({bucketKey:'enrollment',windowMs:60000,maxHits:100}),async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const data=await enrollment(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...data});
  } catch(e) {
    const fail=(code:number,error:string)=>res.status(code).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict||e instanceof ImportError) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if(code==='P6100')return fail(409,'The financial year is closed. Contact the accounts team.');
    if (code==='23505') return fail(409,'Record already exists. Check academic year and admission number.');
    if (code==='GG001') return fail(409,'Check institution license and student capacity.');
    console.error('enrollment_failed',{code});
    return fail(503,'Enrollment unavailable. Please try again.');
  }
});
