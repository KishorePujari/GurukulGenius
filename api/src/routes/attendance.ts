import { Router } from 'express';

export const attendanceRouter = Router();

attendanceRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'attendance', message: 'not implemented' });
});
