import { Router } from 'express';
import { z } from 'zod';
import { requireModuleAccess } from './_authz.js';
import {
  hr_staffServiceHealth,
  loadStaffValidationRules,
  listStaffLookups,
  listStaffProfiles,
  saveStaffValidationRules,
  setStaffActive,
  upsertStaffProfile
} from '../services/hr-staff-service.js';

export const hr_staffRouter = Router();

hr_staffRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'hr-staff',
    viewAnyOf: ['hr.view', 'hr.manage', 'payroll.view', 'payroll.manage', 'access_control.manage'],
    manageAnyOf: ['hr.manage', 'payroll.manage', 'access_control.manage']
  });
  if (!gate) return;
  const health = await hr_staffServiceHealth();
  res.json({
    ...health,
    canManage: gate.canManage
  });
});

const lookupsQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const listQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
  search: z.string().max(200).optional(),
  campusId: z.string().uuid().optional(),
  staffType: z.enum(['TEACHING', 'NON_TEACHING']).optional(),
  roleCode: z.string().max(60).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  sortBy: z.enum(['CODE', 'NAME', 'MOBILE', 'TYPE', 'CAMPUS', 'DEPARTMENT', 'DESIGNATION', 'SERVICE', 'ACTIVE', 'UPDATED_AT']).optional(),
  sortDir: z.enum(['ASC', 'DESC']).optional()
});

const upsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  staffCode: z.string().max(40).optional(),
  mobileNumber: z.string().regex(/^\d{10}$/),
  firstName: z.string().min(1).max(80),
  middleName: z.string().max(80).optional(),
  lastName: z.string().max(80).optional(),
  staffType: z.enum(['TEACHING', 'NON_TEACHING']).optional(),
  campusId: z.string().uuid().optional(),
  employmentType: z.string().max(60).optional(),
  departmentId: z.string().uuid().optional(),
  designationId: z.string().uuid().optional(),
  roleCode: z.string().max(60).optional(),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  experienceYears: z.coerce.number().min(0).max(99).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  email: z.string().max(160).optional(),
  addressLine1: z.string().max(250).optional(),
  addressLine2: z.string().max(250).optional(),
  city: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  postalCode: z.string().max(20).optional(),
  country: z.string().max(120).optional(),
  emergencyContactName: z.string().max(120).optional(),
  emergencyContactMobile: z.string().max(20).optional(),
  aadhaarNumber: z.string().max(20).optional(),
  pfNumber: z.string().max(80).optional(),
  esiNumber: z.string().max(80).optional(),
  panNumber: z.string().max(20).optional(),
  bankAccountName: z.string().max(160).optional(),
  bankAccountNumber: z.string().max(80).optional(),
  bankIfsc: z.string().max(20).optional(),
  bankName: z.string().max(160).optional(),
  bankBranch: z.string().max(160).optional(),
  salaryBasic: z.coerce.number().min(0).max(999999999).optional(),
  salaryDa: z.coerce.number().min(0).max(999999999).optional(),
  salaryTa: z.coerce.number().min(0).max(999999999).optional(),
  salaryHra: z.coerce.number().min(0).max(999999999).optional(),
  salaryOtherAllowance: z.coerce.number().min(0).max(999999999).optional(),
  salaryDeductionPf: z.coerce.number().min(0).max(999999999).optional(),
  salaryDeductionOther: z.coerce.number().min(0).max(999999999).optional(),
  isActive: z.boolean().optional()
});

const statusSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  isActive: z.boolean()
});

const validationRulesQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const validationRulesUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  requirePan: z.boolean().optional(),
  requireAadhaar: z.boolean().optional(),
  requireDob: z.boolean().optional(),
  requireGender: z.boolean().optional(),
  requireEmail: z.boolean().optional(),
  requireAddress: z.boolean().optional(),
  requireEmergencyContact: z.boolean().optional(),
  requireBloodGroup: z.boolean().optional(),
  requireBankDetails: z.boolean().optional(),
  requireProfilePhoto: z.boolean().optional(),
  panRegex: z.string().max(300).optional(),
  aadhaarRegex: z.string().max(300).optional(),
  emailRegex: z.string().max(300).optional(),
  maskAadhaarInUi: z.boolean().optional(),
  mandatoryDocs: z.record(z.unknown()).optional()
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

function statusFromError(error: string): number {
  const text = String(error || '').toLowerCase();
  if (text.includes('not allowed') || text.includes('not authorized')) return 403;
  if (text.includes('token') || text.includes('expired') || text.includes('unauthorized')) return 401;
  if (text.includes('required') || text.includes('valid') || text.includes('invalid')) return 400;
  return 400;
}

hr_staffRouter.get('/lookups', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listStaffLookups({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/staff', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listStaffProfiles({
    token,
    institutionId: parsed.data.institutionId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    search: parsed.data.search,
    campusId: parsed.data.campusId,
    staffType: parsed.data.staffType,
    roleCode: parsed.data.roleCode,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true',
    sortBy: parsed.data.sortBy,
    sortDir: parsed.data.sortDir
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/upsert', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertStaffProfile(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.patch('/staff/status', async (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await setStaffActive(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/validation-rules', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = validationRulesQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await loadStaffValidationRules({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/validation-rules/upsert', async (req, res) => {
  const parsed = validationRulesUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await saveStaffValidationRules(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});
