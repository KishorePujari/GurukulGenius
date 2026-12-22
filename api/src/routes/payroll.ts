import { Router } from 'express';
import { ZodError } from 'zod';
import { payroll } from '../services/payroll.js';
import { AccessDenied } from '../services/timetable.js';
import { SetupConflict } from '../repositories/onboarding.js';
export const payrollRouter=Router();
payrollRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const out=await payroll(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...out});
  } catch(e) {
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if(code==='P6100') return fail(409,'Payroll belongs to a closed financial year.');
    if (code==='23505') return fail(409,'Duplicate entry. Reload before retrying.');
    console.error('payroll_action_failed',{code});
    return fail(503,'Payroll unavailable. Refresh before retrying.');
  }
});
