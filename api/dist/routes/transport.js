import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
export const transportRouter = Router();
transportRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'transport',
        viewAnyOf: ['transport.view', 'transport.manage', 'access_control.manage'],
        manageAnyOf: ['transport.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    res.json({
        ok: true,
        module: 'transport',
        message: 'not implemented',
        canManage: gate.canManage
    });
});
