import { Router } from 'express';

export const dashboardRouter = Router();

dashboardRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'dashboard', message: 'not implemented' });
});
