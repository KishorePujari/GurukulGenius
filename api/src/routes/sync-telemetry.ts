import { Router } from 'express';
import { z } from 'zod';
import { syncDraft } from '../services/private-drafts.js';
import { requireModuleAccess } from './_authz.js';

export const sync_telemetryRouter = Router();

const draft=z.object({
  token:z.string().min(1),institutionId:z.string().uuid(),profileId:z.string().uuid(),campusId:z.string().uuid().optional(),
  kind:z.enum(['homework','message']),action:z.enum(['save','read','clear']),
  revision:z.string().uuid().optional(),expected:z.string().uuid().nullable().optional(),
  fields:z.record(z.string(),z.string().max(24000)).optional()
}).refine(d=>d.action==='read'||(d.action==='clear'?!!d.expected:
  !!d.revision && !!d.fields && JSON.stringify(d.fields).length<=50000));

sync_telemetryRouter.post('/draft',async(req,res,next)=>{
  const parsed=draft.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ok:false,error:'Invalid draft'});
  try {
    const out=await syncDraft(parsed.data);
    res.set('Cache-Control','no-store').status(out.ok?200:'error' in out?403:409).json(out);
  } catch(error) {next(error);}
});

sync_telemetryRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'sync-telemetry',
    viewAnyOf: ['sync_telemetry.view', 'sync_telemetry.manage', 'access_control.manage'],
    manageAnyOf: ['sync_telemetry.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'sync-telemetry',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
