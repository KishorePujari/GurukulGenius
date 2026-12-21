import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
import { ZodError } from 'zod';
import { fees } from '../services/manual-fees.js';
import { AccessDenied } from '../services/timetable.js';
import { SetupConflict } from '../repositories/onboarding.js';

export const feesRouter = Router();

feesRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'fees',
    viewAnyOf: ['fees.view', 'fees.manage'],
    manageAnyOf: ['fees.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'fees',
    message: 'Manual collections',
    canManage: gate.canManage
  });
});

feesRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const out=await fees(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...out});
  } catch(e) {
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if (code==='23505') return fail(409,'Duplicate plan, invoice, request or transaction reference.');
    console.error('fee_action_failed',{code});
    return fail(503,'Fees unavailable. Refresh before retrying.');
  }
});
