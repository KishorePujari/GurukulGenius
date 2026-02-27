import { Router } from 'express';

export const institutionRouter = Router();

institutionRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'institution', message: 'not implemented' });
});
