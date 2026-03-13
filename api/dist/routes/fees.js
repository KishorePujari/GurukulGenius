import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
export const feesRouter = Router();
feesRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'fees',
        viewAnyOf: ['fees.view', 'fees.manage', 'access_control.manage'],
        manageAnyOf: ['fees.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    res.json({
        ok: true,
        module: 'fees',
        message: 'not implemented',
        canManage: gate.canManage
    });
});
