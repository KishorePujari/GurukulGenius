import { Router } from 'express';

export const sync_telemetryRouter = Router();

sync_telemetryRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'sync-telemetry', message: 'not implemented' });
});
