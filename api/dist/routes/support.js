import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
export const supportRouter = Router();
supportRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'support',
        viewAnyOf: ['support.view', 'support.manage', 'support.bot.use', 'access_control.manage'],
        manageAnyOf: ['support.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    res.json({
        ok: true,
        module: 'support',
        message: 'not implemented',
        canManage: gate.canManage
    });
});
