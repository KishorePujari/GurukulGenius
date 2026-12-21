import { Router } from 'express';
import { ZodError } from 'zod';
import { exams } from '../services/exams.js';
import { AccessDenied } from '../services/timetable.js';
import { SetupConflict } from '../repositories/onboarding.js';

export const examsRouter=Router();
examsRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const result=await exams(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...result});
  } catch (e) {
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    console.error('exam_failed',{code:(e as {code?:string}).code});
    return fail(503,'Could not complete this exam action.');
  }
});
