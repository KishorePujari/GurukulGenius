import { Router } from 'express';

export const securityRouter = Router();

securityRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'security', message: 'not implemented' });
});
