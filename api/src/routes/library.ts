import {Router} from 'express';
import {ZodError} from 'zod';
import {library} from '../services/library.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from '../services/timetable.js';

export const libraryRouter=Router();
libraryRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const result=await library(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...result});
  } catch (e) {
    const fail=(code:number,error:string)=>res.status(code).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if (code==='23505') return fail(409,'Duplicate ISBN, barcode, reservation or active loan.');
    console.error('library_failed',{code});
    return fail(503,'Library temporarily unavailable.');
  }
});
