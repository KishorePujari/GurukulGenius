import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
export const dashboardRouter = Router();
dashboardRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'dashboard',
        viewAnyOf: ['dashboard.view', 'dashboard.manage', 'access_control.manage'],
        manageAnyOf: ['dashboard.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    res.json({
        ok: true,
        module: 'dashboard',
        message: 'not implemented',
        canManage: gate.canManage
    });
});
