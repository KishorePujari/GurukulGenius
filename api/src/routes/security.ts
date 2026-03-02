import { Router } from 'express';
import { z } from 'zod';
import {
  getAccountAccessPreview,
  getAccountPermissionOverrides,
  getRolePermissionMatrix,
  listCapabilities,
  resetInstitutionRolePermissions,
  searchInstitutionAccounts,
  upsertAccountPermissionOverride,
  upsertInstitutionCapability,
  upsertInstitutionRolePermission,
  upsertSoftwareCapability
} from '../services/access-control-service.js';
import { listAuditInstitutions, listSensitiveAccessAudit } from '../services/security-audit-service.js';

export const securityRouter = Router();

securityRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'security', message: 'ready' });
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

const targetInstitutionQuery = z.object({
  institutionId: z.string().uuid().optional()
});
const auditQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
  actionType: z.enum(['READ', 'WRITE', 'MASKED_READ', 'EXPORT']).optional(),
  fieldName: z.string().max(120).optional(),
  search: z.string().max(200).optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

securityRouter.get('/capabilities', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = targetInstitutionQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listCapabilities({
    token,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

securityRouter.get('/audit/sensitive', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });
  const out = await listSensitiveAccessAudit({
    token,
    institutionId: parsed.data.institutionId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    actionType: parsed.data.actionType,
    fieldName: parsed.data.fieldName,
    search: parsed.data.search,
    dateFrom: parsed.data.dateFrom,
    dateTo: parsed.data.dateTo
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

securityRouter.get('/audit/institutions', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });
  const out = await listAuditInstitutions({ token });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const softwareCapabilitySchema = z.object({
  token: z.string().min(10),
  featureCode: z.string().min(1),
  isEnabled: z.boolean(),
  config: z.record(z.any()).optional()
});

securityRouter.put('/capabilities/software', async (req, res) => {
  const parsed = softwareCapabilitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertSoftwareCapability(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const institutionCapabilitySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  featureCode: z.string().min(1),
  isEnabled: z.boolean(),
  useProductDefault: z.boolean().optional(),
  config: z.record(z.any()).optional()
});

securityRouter.put('/capabilities/institution', async (req, res) => {
  const parsed = institutionCapabilitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertInstitutionCapability({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    featureCode: parsed.data.featureCode,
    isEnabled: parsed.data.isEnabled,
    useProductDefault: parsed.data.useProductDefault,
    config: parsed.data.config
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

securityRouter.get('/rbac/matrix', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = targetInstitutionQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await getRolePermissionMatrix({
    token,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const rolePermissionUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  roleCode: z.string().min(1),
  permissionCode: z.string().min(1),
  isAllowed: z.boolean(),
  reason: z.string().max(500).optional()
});

securityRouter.put('/rbac/role-permission', async (req, res) => {
  const parsed = rolePermissionUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertInstitutionRolePermission({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    roleCode: parsed.data.roleCode,
    permissionCode: parsed.data.permissionCode,
    isAllowed: parsed.data.isAllowed,
    reason: parsed.data.reason
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const rolePermissionResetSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  roleCode: z.string().min(1),
  moduleCode: z.string().min(1).optional()
});

securityRouter.put('/rbac/role-permission/reset', async (req, res) => {
  const parsed = rolePermissionResetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await resetInstitutionRolePermissions({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    roleCode: parsed.data.roleCode,
    moduleCode: parsed.data.moduleCode
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const accountSearchQuerySchema = z.object({
  q: z.string().min(1),
  institutionId: z.string().uuid().optional()
});

securityRouter.get('/users/search', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = accountSearchQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await searchInstitutionAccounts({
    token,
    q: parsed.data.q,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const accountOverrideQuerySchema = z.object({
  accountId: z.string().uuid(),
  institutionId: z.string().uuid().optional()
});

securityRouter.get('/users/overrides', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = accountOverrideQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await getAccountPermissionOverrides({
    token,
    accountId: parsed.data.accountId,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

securityRouter.get('/users/access-preview', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = accountOverrideQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await getAccountAccessPreview({
    token,
    accountId: parsed.data.accountId,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const accountOverrideUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  accountId: z.string().uuid(),
  permissionCode: z.string().min(1),
  effect: z.enum(['ALLOW', 'REVOKE']),
  reason: z.string().max(500).optional(),
  validFrom: z.string().optional(),
  validUntil: z.string().optional()
});

securityRouter.put('/users/overrides', async (req, res) => {
  const parsed = accountOverrideUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertAccountPermissionOverride({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    accountId: parsed.data.accountId,
    permissionCode: parsed.data.permissionCode,
    effect: parsed.data.effect,
    reason: parsed.data.reason,
    validFrom: parsed.data.validFrom,
    validUntil: parsed.data.validUntil
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});
