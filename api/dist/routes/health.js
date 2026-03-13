import { Router } from 'express';
import { db } from '../db.js';
export const healthRouter = Router();
healthRouter.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'gurukul-genius-api', at: new Date().toISOString() });
});
healthRouter.get('/ready', async (_req, res) => {
    try {
        await db.query('SELECT 1');
        res.json({ ok: true, db: 'up', runner: 'not_started' });
    }
    catch (_error) {
        res.status(503).json({ ok: false, db: 'down', runner: 'not_started' });
    }
});
