import { Router } from 'express';

export const hr_staffRouter = Router();

hr_staffRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'hr-staff', message: 'not implemented' });
});
