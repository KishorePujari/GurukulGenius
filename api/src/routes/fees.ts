import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
import { ZodError } from 'zod';
import { fees } from '../services/manual-fees.js';
import {paymentAccounts} from '../services/payment-routes.js';
import {finance} from '../services/finance.js';
import {books} from '../services/books.js';
import {feeWebhook} from '../services/fees-gateway-service.js';
import {createSimpleRateLimiter} from '../middleware/rate-limit.js';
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

feesRouter.post('/payment-callback/:school',async(req,res)=>{
  try {
    if (!await feeWebhook(req.params.school,req.body,req.get('x-razorpay-signature')||'')) return res.sendStatus(403);
    return res.sendStatus(204);
  } catch { return res.sendStatus(503); }
});
feesRouter.post(['/checkout','/check','/consent','/registrationStatus','/familyCheckout'],createSimpleRateLimiter({bucketKey:'fee-checkout',windowMs:60000,maxHits:30}));
feesRouter.post('/accounts/register',createSimpleRateLimiter({bucketKey:'merchant-verification',windowMs:60000,maxHits:10}));
feesRouter.post('/finance/sync',createSimpleRateLimiter({bucketKey:'finance-sync',windowMs:60000,maxHits:10}));
feesRouter.post(['/accounts/:action','/finance/:action','/books/:action','/:action'],async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const handler=req.path.toLowerCase().startsWith('/accounts/')?paymentAccounts:
      req.path.toLowerCase().startsWith('/books/')?books:
      req.path.toLowerCase().startsWith('/finance/')?finance:fees;
    const out=await handler(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',req.params.action,req.body);
    return res.json({ok:true,...out});
  } catch(e) {
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if (e instanceof ZodError) return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    if (e instanceof AccessDenied) return fail(403,e.message);
    if (e instanceof SetupConflict) return fail(409,e.message);
    const code=(e as {code?:string}).code;
    if(code==='P6100') return fail(409,'Financial year closed. Request a controlled reopen before changing this date.');
    if(code==='23505'&&req.path.startsWith('/books/')) return fail(409,'Duplicate vendor bill or payment reference. Refresh before retrying.');
    if(code==='23505'&&req.path.endsWith('/register')) return fail(409,'Alias or API key already registered.');
    if (code==='23505') return fail(409,req.path.startsWith('/accounts/')?'A proposal for this scope and category is already pending.':'Duplicate plan, invoice, request or transaction reference.');
    console.error('fee_action_failed',{code});
    return fail(503,'Fees unavailable. Refresh before retrying.');
  }
});
