import { Router } from 'express';
import { z } from 'zod';
import {
  getNotificationCatalog,
  listInstitutionNotificationPolicies,
  listResolvedNotificationPreferences,
  listSoftwareNotificationPolicies,
  upsertInstitutionNotificationPolicy,
  upsertSoftwareNotificationPolicy,
  updateUserNotificationPreferences
} from '../services/notifications-service.js';
import { requireModuleAccess } from './_authz.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'notifications', message: 'ready' });
});

notificationsRouter.get('/status', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'notifications',
    viewAnyOf: ['notifications.view', 'notifications.manage', 'access_control.manage'],
    manageAnyOf: ['notifications.manage', 'access_control.manage']
  });
  if (!gate) return;
  return res.json({
    ok: true,
    module: 'notifications',
    message: 'ready',
    canManage: gate.canManage
  });
});

const policyModeSchema = z.enum(['INHERIT', 'MANDATORY_ON', 'MANDATORY_OFF', 'USER_CONTROLLED']);

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

notificationsRouter.get('/catalog', async (_req, res) => {
  const out = await getNotificationCatalog();
  return res.json(out);
});

notificationsRouter.get('/preferences', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const out = await listResolvedNotificationPreferences({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const preferencePatchSchema = z.object({
  notificationCode: z.string().min(1),
  enabled: z.boolean()
});

const preferenceUpdateSchema = z.object({
  token: z.string().min(10),
  updates: z.array(preferencePatchSchema).min(1)
});

notificationsRouter.patch('/preferences', async (req, res) => {
  const parsed = preferenceUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await updateUserNotificationPreferences(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

notificationsRouter.get('/institution/policies', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const out = await listInstitutionNotificationPolicies({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

notificationsRouter.get('/software/policies', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const out = await listSoftwareNotificationPolicies({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const institutionPolicyUpsertSchema = z.object({
  token: z.string().min(10),
  notificationCode: z.string().min(1),
  roleCode: z.string().min(1).optional(),
  policyMode: policyModeSchema,
  defaultEnabledOverride: z.boolean().nullable().optional()
});

notificationsRouter.put('/institution/policies', async (req, res) => {
  const parsed = institutionPolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertInstitutionNotificationPolicy(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('Not allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const softwarePolicyUpsertSchema = z.object({
  token: z.string().min(10),
  notificationCode: z.string().min(1),
  roleCode: z.string().min(1).optional(),
  policyMode: policyModeSchema,
  defaultEnabledOverride: z.boolean().nullable().optional()
});

notificationsRouter.put('/software/policies', async (req, res) => {
  const parsed = softwarePolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertSoftwareNotificationPolicy(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('Not allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});
