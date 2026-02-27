import { Router } from 'express';

export const supportRouter = Router();

supportRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'support', message: 'not implemented' });
});
