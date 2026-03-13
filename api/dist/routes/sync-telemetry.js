import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';
export const sync_telemetryRouter = Router();
sync_telemetryRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'sync-telemetry',
        viewAnyOf: ['sync_telemetry.view', 'sync_telemetry.manage', 'access_control.manage'],
        manageAnyOf: ['sync_telemetry.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    res.json({
        ok: true,
        module: 'sync-telemetry',
        message: 'not implemented',
        canManage: gate.canManage
    });
});
