import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';

export const attendanceRouter = Router();

attendanceRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'attendance',
    viewAnyOf: ['attendance.view', 'attendance.manage', 'access_control.manage'],
    manageAnyOf: ['attendance.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'attendance',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
