import { Router } from 'express';

export const botRouter = Router();

botRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'bot', message: 'not implemented' });
});
