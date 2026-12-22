import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { statusFromAccessError } from './_status.js';
import {
  deleteCapabilityDependency,
  getCapabilityDependencyHealth,
  listCapabilityDependencies,
  listCapabilityPlanMappings,
  listCapabilities,
  listCapabilityRegistry,
  listEffectiveCapabilities,
  upsertCapabilityFeatureMapping,
  upsertCapabilityDependency,
  upsertCapabilityPlanMapping,
  upsertCapabilityRegistry,
  upsertInstitutionCapability,
  upsertSoftwareCapability
} from '../services/access-control-service.js';
import { listAccessControlAudit, listAuditInstitutions } from '../services/security-audit-service.js';

export const softwareCapabilitiesRouter = Router();

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

const targetInstitutionQuery = z.object({
  institutionId: z.string().uuid().optional()
});

const softwareCapabilitySchema = z.object({
  token: z.string().min(10),
  featureCode: z.string().min(1),
  isEnabled: z.boolean(),
  config: z.record(z.any()).optional()
});

const institutionCapabilitySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  featureCode: z.string().min(1),
  isEnabled: z.boolean(),
  useProductDefault: z.boolean().optional(),
  config: z.record(z.any()).optional()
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

const capabilityFeatureUpsertSchema = z.object({
  token: z.string().min(10),
  capabilityCode: z.string().min(1),
  permissionCode: z.string().min(1),
  permissionName: z.string().optional(),
  permissionModuleCode: z.string().optional(),
  isActive: z.boolean()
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

const planMappingQuerySchema = z.object({
  planCode: z.string().max(60).optional()
});

const planMappingUpsertSchema = z.object({
  token: z.string().min(10),
  planCode: z.string().min(1).max(60),
  capabilityCode: z.string().min(1),
  defaultEnabled: z.boolean(),
  isActive: z.boolean().optional()
});

softwareCapabilitiesRouter.get('/', async (req, res) => {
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

softwareCapabilitiesRouter.put('/software', async (req, res) => {
  const parsed = softwareCapabilitySchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertSoftwareCapability(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.put('/institution', async (req, res) => {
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

softwareCapabilitiesRouter.get('/registry', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listCapabilityRegistry({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/dependencies', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const capabilityCode = String(req.query.capabilityCode || '').trim();
  const out = await listCapabilityDependencies({ token, capabilityCode: capabilityCode || undefined });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/plan-mappings', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = planMappingQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await listCapabilityPlanMappings({ token, planCode: parsed.data.planCode });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.put('/plan-mappings', async (req, res) => {
  const parsed = planMappingUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityPlanMapping(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.post('/dependencies', async (req, res) => {
  const parsed = dependencyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityDependency(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.put('/dependencies/:id', async (req, res) => {
  const parsed = dependencyUpsertSchema.safeParse({
    ...req.body,
    dependencyId: String(req.params.id || '').trim() || req.body?.dependencyId
  });
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityDependency(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.delete('/dependencies/:id', async (req, res) => {
  const parsed = dependencyDeleteSchema.safeParse({
    token: resolveToken(req) || String(req.body?.token || ''),
    dependencyId: String(req.params.id || '').trim()
  });
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await deleteCapabilityDependency(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/capabilities/:capabilityCode/dependency-health', async (req, res) => {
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

softwareCapabilitiesRouter.get('/me/effective-capabilities', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listEffectiveCapabilities({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/institutions/:institutionId/effective-capabilities', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const institutionId = String(req.params.institutionId || '').trim();
  if (!institutionId) return sendBadRequest(res, 'institutionId is required', 'institutionId');
  const out = await listEffectiveCapabilities({ token, targetInstitutionId: institutionId });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/effective/:capabilityCode', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listEffectiveCapabilities({
    token,
    targetInstitutionId: String(req.query.institutionId || '').trim() || undefined
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  const wanted = String(req.params.capabilityCode || '').trim().toUpperCase();
  const row = (out.capabilities || []).find((x) => String(x.featureCode || '').trim().toUpperCase() === wanted);
  if (!row) return res.status(404).json({ ok: false, error: 'Capability not found' });
  return res.json({ ok: true, institutionId: out.institutionId, capability: row });
});

softwareCapabilitiesRouter.put('/registry', async (req, res) => {
  const parsed = capabilityRegistryUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityRegistry(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.put('/registry/feature', async (req, res) => {
  const parsed = capabilityFeatureUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertCapabilityFeatureMapping(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/audit/institutions', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listAuditInstitutions({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

softwareCapabilitiesRouter.get('/audit/mutations', async (req, res) => {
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
