import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';

export const studentsRouter = Router();

studentsRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'students',
    viewAnyOf: ['students.view', 'students.manage', 'access_control.manage'],
    manageAnyOf: ['students.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'students',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
