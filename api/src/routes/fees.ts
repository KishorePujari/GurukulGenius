import { Router } from 'express';

export const feesRouter = Router();

feesRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'fees', message: 'not implemented' });
});
