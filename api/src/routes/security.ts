import { Router } from 'express';
import {manageMobileSecurity} from '../services/mobile-security.js';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { statusFromAccessError } from './_status.js';
import {
  deleteCapabilityDependency,
  getCapabilityDependencyHealth,
  listCapabilityRegistry,
  listCapabilityDependencies,
  listEffectiveCapabilities,
  getAccountAccessPreview,
  getAccountPermissionOverrides,
  getSoftwareRolePermissionMatrix,
  getRolePermissionMatrix,
  listCapabilities,
  resetSoftwareRolePermissions,
  resetInstitutionRolePermissions,
  searchInstitutionAccounts,
  upsertCapabilityFeatureMapping,
  upsertCapabilityDependency,
  upsertCapabilityRegistry,
  upsertAccountPermissionOverride,
  upsertSoftwareRolePermission,
  upsertInstitutionCapability,
  upsertInstitutionRolePermission,
  upsertSoftwareCapability
} from '../services/access-control-service.js';
import { listAccessControlAudit, listAuditInstitutions, listSensitiveAccessAudit } from '../services/security-audit-service.js';

export const securityRouter = Router();

securityRouter.post('/mobile-access',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try {
    const out=await manageMobileSecurity(resolveToken(req)||req.body?.token,req.body);
    if(!out)return res.status(403).json({ok:false,error:'Mobile access unavailable for this selection.'});
    return res.json(out);
  } catch {
    return res.status(503).json({ok:false,error:'Mobile access unavailable. Refresh and try again.'});
  }
});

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
const accessControlAuditQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(200).optional(),
  eventCode: z.string().max(160).optional(),
  search: z.string().max(240).optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

securityRouter.get('/capabilities', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = targetInstitutionQuery.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listCapabilities({
    token,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

securityRouter.get('/audit/sensitive', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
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
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/audit/institutions', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listAuditInstitutions({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/audit/access-control', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = accessControlAuditQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await listAccessControlAudit({
    token,
    institutionId: parsed.data.institutionId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    eventCode: parsed.data.eventCode,
    search: parsed.data.search,
    dateFrom: parsed.data.dateFrom,
    dateTo: parsed.data.dateTo
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertSoftwareCapability(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/capabilities/registry', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listCapabilityRegistry({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const capabilityRegistryUpsertSchema = z.object({
  token: z.string().min(10),
  capabilityCode: z.string().min(1),
  capabilityName: z.string().min(1),
  moduleCode: z.string().min(1),
  description: z.string().optional(),
  allowInstitutionOverride: z.boolean(),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional()
});

securityRouter.put('/capabilities/registry', async (req, res) => {
  const parsed = capabilityRegistryUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityRegistry(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const capabilityFeatureUpsertSchema = z.object({
  token: z.string().min(10),
  capabilityCode: z.string().min(1),
  permissionCode: z.string().min(1),
  permissionName: z.string().optional(),
  permissionModuleCode: z.string().optional(),
  isActive: z.boolean()
});

const dependencyUpsertSchema = z.object({
  token: z.string().min(10),
  dependencyId: z.string().uuid().optional(),
  sourceCapabilityCode: z.string().min(1),
  dependsOnCapabilityCode: z.string().min(1),
  dependencyType: z.enum(['HARD', 'SOFT']),
  isActive: z.boolean().optional()
});

const dependencyDeleteSchema = z.object({
  token: z.string().min(10),
  dependencyId: z.string().uuid()
});

securityRouter.put('/capabilities/registry/feature', async (req, res) => {
  const parsed = capabilityFeatureUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityFeatureMapping(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/capabilities/dependencies', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const capabilityCode = String(req.query.capabilityCode || '').trim();
  const out = await listCapabilityDependencies({ token, capabilityCode: capabilityCode || undefined });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.post('/capabilities/dependencies', async (req, res) => {
  const parsed = dependencyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityDependency(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.put('/capabilities/dependencies/:id', async (req, res) => {
  const parsed = dependencyUpsertSchema.safeParse({
    ...req.body,
    dependencyId: String(req.params.id || '').trim() || req.body?.dependencyId
  });
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityDependency(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.delete('/capabilities/dependencies/:id', async (req, res) => {
  const parsed = dependencyDeleteSchema.safeParse({
    token: resolveToken(req) || String(req.body?.token || ''),
    dependencyId: String(req.params.id || '').trim()
  });
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await deleteCapabilityDependency(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/capabilities/:capabilityCode/dependency-health', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await getCapabilityDependencyHealth({
    token,
    capabilityCode: String(req.params.capabilityCode || ''),
    targetInstitutionId: String(req.query.institutionId || '').trim() || undefined
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/capabilities/me/effective', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listEffectiveCapabilities({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/capabilities/institutions/:institutionId/effective', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const institutionId = String(req.params.institutionId || '').trim();
  if (!institutionId) return sendBadRequest(res, 'institutionId is required', 'institutionId');
  const out = await listEffectiveCapabilities({ token, targetInstitutionId: institutionId });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertInstitutionCapability({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    featureCode: parsed.data.featureCode,
    isEnabled: parsed.data.isEnabled,
    useProductDefault: parsed.data.useProductDefault,
    config: parsed.data.config
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

securityRouter.get('/rbac/matrix', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = targetInstitutionQuery.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getRolePermissionMatrix({
    token,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

securityRouter.get('/rbac/software/matrix', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await getSoftwareRolePermissionMatrix({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertInstitutionRolePermission({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    roleCode: parsed.data.roleCode,
    permissionCode: parsed.data.permissionCode,
    isAllowed: parsed.data.isAllowed,
    reason: parsed.data.reason
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const softwareRolePermissionUpsertSchema = z.object({
  token: z.string().min(10),
  roleCode: z.string().min(1),
  permissionCode: z.string().min(1),
  isAllowed: z.boolean()
});

securityRouter.put('/rbac/software/role-permission', async (req, res) => {
  const parsed = softwareRolePermissionUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertSoftwareRolePermission(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await resetInstitutionRolePermissions({
    token: parsed.data.token,
    targetInstitutionId: parsed.data.institutionId,
    roleCode: parsed.data.roleCode,
    moduleCode: parsed.data.moduleCode
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const softwareRolePermissionResetSchema = z.object({
  token: z.string().min(10),
  roleCode: z.string().min(1),
  moduleCode: z.string().min(1).optional()
});

securityRouter.put('/rbac/software/role-permission/reset', async (req, res) => {
  const parsed = softwareRolePermissionResetSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await resetSoftwareRolePermissions(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const accountSearchQuerySchema = z.object({
  q: z.string().min(1),
  institutionId: z.string().uuid().optional()
});

securityRouter.get('/users/search', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = accountSearchQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await searchInstitutionAccounts({
    token,
    q: parsed.data.q,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const accountOverrideQuerySchema = z.object({
  accountId: z.string().uuid(),
  institutionId: z.string().uuid().optional()
});

securityRouter.get('/users/overrides', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = accountOverrideQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getAccountPermissionOverrides({
    token,
    accountId: parsed.data.accountId,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

securityRouter.get('/users/access-preview', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = accountOverrideQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getAccountAccessPreview({
    token,
    accountId: parsed.data.accountId,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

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
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});
