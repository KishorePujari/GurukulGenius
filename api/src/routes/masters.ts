import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';

export const mastersRouter = Router();

mastersRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'masters',
    viewAnyOf: ['masters.view', 'masters.manage', 'access_control.manage'],
    manageAnyOf: ['masters.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'masters',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
