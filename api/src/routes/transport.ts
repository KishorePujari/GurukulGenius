import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
import { ZodError } from 'zod';
import { transport } from '../services/transport.js';
import { AccessDenied } from '../services/timetable.js';
import { SetupConflict } from '../repositories/onboarding.js';

export const transportRouter = Router();

transportRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'transport',
    viewAnyOf: ['transport.view', 'transport.manage'],
    manageAnyOf: ['transport.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'transport',
    message: 'Campus transport',
    canManage: gate.canManage
  });
});

transportRouter.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const result=await transport(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...result});
  } catch(e) {
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if (code==='23505') return fail(409,'Duplicate registration, assignment or trip. Refresh and check availability.');
    console.error('transport_failed',{code});
    return fail(503,'Transport unavailable. Refresh before retrying.');
  }
});

