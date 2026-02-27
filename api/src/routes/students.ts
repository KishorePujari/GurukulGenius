import { Router } from 'express';

export const studentsRouter = Router();

studentsRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'students', message: 'not implemented' });
});
