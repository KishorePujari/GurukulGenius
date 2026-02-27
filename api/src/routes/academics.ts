import { Router } from 'express';

export const academicsRouter = Router();

academicsRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'academics', message: 'not implemented' });
});
