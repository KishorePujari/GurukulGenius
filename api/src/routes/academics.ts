import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';

export const academicsRouter = Router();

academicsRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'academics',
    viewAnyOf: ['academics.view', 'academics.manage', 'access_control.manage'],
    manageAnyOf: ['academics.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'academics',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
