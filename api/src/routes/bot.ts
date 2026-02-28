import { Router } from 'express';
import { requireModuleAccess } from './_authz.js';

export const botRouter = Router();

botRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'bot',
    viewAnyOf: ['support.bot.use', 'support.manage', 'access_control.manage'],
    manageAnyOf: ['support.manage', 'access_control.manage']
  });
  if (!gate) return;
  res.json({
    ok: true,
    module: 'bot',
    message: 'not implemented',
    canManage: gate.canManage
  });
});
