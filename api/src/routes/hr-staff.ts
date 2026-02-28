import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';

export const hr_staffRouter = Router();

hr_staffRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'hr-staff',
    viewAnyOf: ['hr.view', 'hr.manage', 'payroll.view', 'payroll.manage', 'access_control.manage'],
    manageAnyOf: ['hr.manage', 'payroll.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'hr-staff',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
