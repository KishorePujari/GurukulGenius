import { Router } from 'express';

export const mastersRouter = Router();

mastersRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'masters', message: 'not implemented' });
});
