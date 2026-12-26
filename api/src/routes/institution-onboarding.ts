import { schools } from '../repositories/readiness.js';
import { changeSchema, readiness } from '../services/readiness.js';
import { Router } from 'express';
import { z } from 'zod';
import { createSimpleRateLimiter } from '../middleware/rate-limit.js';
import { boards, drafts, openDraft, saveDraft, history, SetupConflict, transaction } from '../repositories/onboarding.js';
import { draftSchema } from '../services/onboarding.js';
import { activate, activationSchema, canOnboard, canSetDaily, onboard, renew, schoolSchema, starters } from '../services/onboarding.js';
import { resolveTenantAccessFromToken } from '../services/tenant-access-service.js';
import { resolveToken } from './_authz.js';

export const onboardingRouter = Router();
onboardingRouter.post('/activate',createSimpleRateLimiter({bucketKey:'onboarding:activate',windowMs:60000,maxHits:5}));
onboardingRouter.use(async (req,res) => {
  res.set('Cache-Control','no-store');
  const fail = (status:number,error:string) => res.status(status).json({ok:false,error});
  try {
    if (req.method==='POST' && req.path==='/activate') {
      await activate(activationSchema.parse(req.body));
      return res.json({ok:true});
    }
    if (!req.headers.authorization?.startsWith('Bearer ')) return fail(401,'Bearer token required.');
    const auth = await resolveTenantAccessFromToken({token:resolveToken(req),attendanceScope:['ATTENDANCE_POLICY']});
    if (!auth.ok) return fail(401,auth.error);
    const actor = auth.access;
    if (!canOnboard(actor)) return fail(403,'Company onboarding permissions required.');
    if (req.path==='/drafts' && req.method==='GET') {
      const page=z.coerce.number().int().min(1).max(100000).parse(req.query.page??1);
      const rows=await drafts(actor,page);
      return res.json({ok:true,rows:rows.slice(0,10),more:rows.length>10});
    }
    if (req.path==='/drafts' && req.method==='POST'){
      const draft=draftSchema.parse(req.body);
      return res.json({ok:true,revision:await transaction(c=>saveDraft(c,actor,draft))});
    }
    const draft=req.path.match(/^\/drafts\/([^/]+)$/);
    if (req.method==='GET' && draft)
      return res.json({ok:true,draft:await openDraft(actor,z.string().uuid().parse(draft[1]))});
    if (req.method==='GET' && req.path==='/schools') {
      const search = z.string().trim().max(120).parse(req.query.search ?? '');
      const page = z.coerce.number().int().min(1).max(100000).parse(req.query.page ?? 1);
      const rows = await schools(search,page);
      return res.json({ok:true,rows:rows.slice(0,20),more:rows.length>20});
    }
    const school = req.path.match(/^\/schools\/([^/]+)\/readiness$/);
    if (school && ['GET','POST'].includes(req.method)) {
      const id = z.string().uuid().parse(school[1]);
      if (req.method==='POST' && !actor.permissions.includes('onboarding.lifecycle.manage')) {
        return fail(403,'Lifecycle permission required.');
      }
      const change = req.method==='POST' ? changeSchema.parse(req.body) : undefined;
      return res.json({ok:true,school:await readiness(actor,id,change)});
    }
    if (req.method==='GET' && req.path==='/templates') {
      const academic=actor.permissions.includes('academics.manage');
      const {channels}=await import('../services/invitations.js');
      return res.json({ok:true,templates:starters,academic,boards:academic?await boards():[],daily:academic&&canSetDaily(actor),sms:channels().includes('SMS')});
    }
    if (req.method==='GET' && req.path==='/jobs') {
      const rows = await history(z.coerce.number().int().min(1).max(100000).parse(req.query.page ?? 1),z.string().uuid().optional().parse(req.query.job));
      return res.json({ok:true,rows:rows.slice(0,10),more:rows.length>10});
    }
    if (req.method==='POST' && req.path==='/jobs/create') {
      return res.json({ok:true,...await onboard(actor,schoolSchema.parse(req.body))});
    }
    const match = req.path.match(/^\/jobs\/([^/]+)\/invitation$/);
    if (req.method==='POST' && match) {
      return res.json({ok:true,invitation:await renew(actor,z.string().uuid().parse(match[1]))});
    }
    return fail(404,'Unknown onboarding operation');
  } catch (error) {
    if (error instanceof z.ZodError) return fail(400,error.issues[0].path.join('.')+': '+error.issues[0].message);
    if (error instanceof SetupConflict) return fail(409,error.message);
    const code = (error as {code?:string}).code;
    if (code==='GG001') return fail(409,'Check the school subscription and campus limit before continuing.');
    if (code==='23505') return fail(409,'School or administrator already exists. Check onboarding history.');
    console.error('onboarding_failed',{code});
    return fail(503,'Setup unavailable. Check onboarding history before retrying.');
  }
});
