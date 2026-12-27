import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { requireModuleAccess } from './_authz.js';
import { resolveFeatureFlag, resolveScopedInstitution, resolveTenantAccessFromToken } from '../services/tenant-access-service.js';
import {
  applyStaffLeaveRequest,
  getOwnLeaveSummary,
  getOwnStaffWorkflow,
  archiveStaffProfile,
  deactivateStaffExperience,
  deactivateStaffQualification,
  getStaffWorkflow,
  getStaffSensitiveDetails,
  getOwnStaffProfile,
  hr_staffServiceHealth,
  listInstitutionLeavePolicies,
  listMyActionTasks,
  listStaffLeaveRequests,
  listStaffWorkflowRequests,
  lookupIfscDetails,
  loadStaffValidationRules,
  reviewStaffLeaveRequest,
  reviewStaffWorkflowRequest,
  listStaffLookups,
  listStaffProfiles,
  restoreStaffProfile,
  saveStaffValidationRules,
  setStaffActive,
  upsertStaffAttendanceSettings,
  upsertStaffExperience,
  upsertInstitutionLeavePolicy,
  upsertStaffLeaveBalance,
  updateOwnStaffProfile,
  uploadOwnStaffWorkflowDocument,
  uploadOwnStaffPhoto,
  uploadStaffPhoto,
  upsertStaffQualification,
  upsertStaffProfile,
  updateMyTaskState
} from '../services/hr-staff-service.js';

import { hrFeatures, type HrFeature } from '../services/feature-policy.js';

export const hr_staffRouter = Router();

hr_staffRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'hr-staff',
    viewAnyOf: ['hr.view', 'hr.manage'],
    manageAnyOf: ['hr.manage']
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
  archived: z.enum(['true', 'false']).optional(),
  sortBy: z.enum(['CODE', 'NAME', 'MOBILE', 'TYPE', 'CAMPUS', 'DEPARTMENT', 'DESIGNATION', 'SERVICE', 'ACTIVE', 'UPDATED_AT']).optional(),
  sortDir: z.enum(['ASC', 'DESC']).optional()
});
const sensitiveQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  reason: z.string().min(8).max(400)
});

const upsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  staffCode: z.string().max(40).optional(),
  mobileNumber: z.string().regex(/^(?:\d{10}|\*{6}\d{4})$/),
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
  profilePhotoUrl: z.string().max(500).optional(),
  registration:z.object({revision:z.number().int().positive(),answers:z.record(z.string().max(2000))}).strict().optional(),
  locationLatitude: z.coerce.number().min(-90).max(90).optional(),
  locationLongitude: z.coerce.number().min(-180).max(180).optional(),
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
const staffLifecycleSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid()
});

const validationRulesQuerySchema = z.object({
  staffId:z.string().uuid().optional(),
  campusId:z.string().uuid().optional(),
  registration:z.literal('1').optional(),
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
  payCalcMode: z.enum(['MANUAL_COMPONENTS', 'AUTO_FROM_BASIC']).optional(),
  daPercent: z.coerce.number().min(0).max(1000).optional(),
  taPercent: z.coerce.number().min(0).max(1000).optional(),
  hraPercent: z.coerce.number().min(0).max(1000).optional(),
  pfDeductionPercent: z.coerce.number().min(0).max(1000).optional(),
  panRegex: z.string().max(300).optional(),
  aadhaarRegex: z.string().max(300).optional(),
  emailRegex: z.string().max(300).optional(),
  maskAadhaarInUi: z.boolean().optional(),
  mandatoryDocs: z.record(z.unknown()).optional()
});

const photoUploadSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  fileName: z.string().max(120).optional(),
  mimeType: z.string().min(3).max(80),
  dataBase64: z.string().min(20)
});

const workflowDocUploadSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  fileName: z.string().max(160).optional(),
  mimeType: z.string().min(3).max(80),
  dataBase64: z.string().min(20)
});

const ifscQuerySchema = z.object({
  ifsc: z.string().min(11).max(11)
});

const selfProfileQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const selfWorkflowQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const taskStateSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  taskType: z.string().min(3).max(80),
  action: z.enum(['DONE', 'SNOOZE', 'RESET']),
  snoozeUntil: z.string().datetime().optional()
});

const selfProfileUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  profilePhotoUrl: z.string().max(500).optional(),
  locationLatitude: z.coerce.number().min(-90).max(90).optional(),
  locationLongitude: z.coerce.number().min(-180).max(180).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  bloodGroup: z.string().max(20).optional(),
  maritalStatus: z.string().max(40).optional(),
  nationality: z.string().max(120).optional(),
  mobileAlternate: z.string().max(20).optional(),
  emailPersonal: z.string().max(160).optional(),
  whatsappNumber: z.string().max(20).optional(),
  currentAddressLine1: z.string().max(250).optional(),
  currentAddressLine2: z.string().max(250).optional(),
  currentCity: z.string().max(120).optional(),
  currentState: z.string().max(120).optional(),
  currentPincode: z.string().max(20).optional(),
  currentCountry: z.string().max(120).optional(),
  emergencyContactName: z.string().max(120).optional(),
  emergencyContactRelation: z.string().max(80).optional(),
  emergencyContactPhone: z.string().max(20).optional()
});

const workflowQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid()
});

const qualificationUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  id: z.string().uuid().optional(),
  qualificationName: z.string().max(160).optional(),
  degreeName: z.string().max(160).optional(),
  institutionName: z.string().max(160).optional(),
  completionYear: z.coerce.number().int().min(1950).max(2100).optional(),
  percentageOrCgpa: z.string().max(40).optional(),
  teacherTraining: z.string().max(160).optional(),
  certificationName: z.string().max(160).optional(),
  isHighest: z.boolean().optional(),
  documentUrl: z.string().max(500).optional()
});

const qualificationDeactivateSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  id: z.string().uuid()
});

const experienceUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  id: z.string().uuid().optional(),
  employerName: z.string().min(1).max(200),
  roleName: z.string().max(160).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).optional()
});

const experienceDeactivateSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  id: z.string().uuid()
});

const attendanceUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  attendanceMode: z.enum(['BIOMETRIC', 'RFID', 'MANUAL', 'GEO']).optional(),
  shiftStartTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  shiftEndTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  weeklyOffPattern: z.string().max(120).optional(),
  lateMarkRules: z.string().max(250).optional(),
  overtimeAllowed: z.boolean().optional()
});

const leaveUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid(),
  leaveType: z.string().min(1).max(40),
  balanceDays: z.coerce.number().min(0).max(400),
  carryForwardDays: z.coerce.number().min(0).max(400).optional(),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

const workflowRequestsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional()
});

const workflowRequestReviewSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  requestType: z.enum(['QUALIFICATION', 'EXPERIENCE']),
  requestId: z.string().uuid(),
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewNotes: z.string().max(500).optional(),
  lockAfterApprove: z.boolean().optional()
});

const leavePolicyUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  leaveType: z.string().min(1).max(40),
  annualQuotaDays: z.coerce.number().min(0).max(365),
  carryForwardLimitDays: z.coerce.number().min(0).max(365).optional(),
  requiresManagerApproval: z.boolean().optional(),
  isActive: z.boolean().optional()
});

const leavePoliciesQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const leaveRequestApplySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  leaveType: z.string().min(1).max(40),
  fromDate: z.string().date(),
  toDate: z.string().date(),
  totalDays: z.coerce.number().min(0.5).max(365),
  reason: z.string().max(500).optional()
});

const leaveRequestReviewSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  requestId: z.string().uuid(),
  decision: z.enum(['APPROVE', 'REJECT', 'CANCEL']),
  note: z.string().max(500).optional()
});

const leaveRequestsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  staffId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional()
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

function statusFromError(error: string): number {
  const text = String(error || '').toLowerCase();
  if(text.includes('not found'))return 404;
  if (text.includes('capability') || text.includes('feature')) return 403;
  if (text.includes('not allowed') || text.includes('not authorized')) return 403;
  if (text.includes('token') || text.includes('expired') || text.includes('unauthorized')) return 401;
  if (text.includes('required') || text.includes('valid') || text.includes('invalid')) return 400;
  return 400;
}

async function enforceCapability(input: {
  token: string;
  featureCode: HrFeature | readonly HrFeature[];
  targetInstitutionId?: string;
}): Promise<
  | { ok: true; isEnabled: boolean; source: 'CAMPUS' | 'INSTITUTION' | 'PRODUCT' | 'NONE'; institutionId: string }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token });
  if (!resolved.ok) return resolved;
  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'HR_CAPABILITY_TENANT_SCOPE'
  });
  if (!scoped.ok) return scoped;
  const institutionId = String(scoped.institutionId || '').trim();
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  const owners = typeof input.featureCode === 'string' ? [input.featureCode] : input.featureCode;
  for (const featureCode of owners) {
    const flag = await resolveFeatureFlag({
      featureCode, institutionId,
      campusId: institutionId === resolved.access.tenantId ? resolved.access.campusId || null : null
    });
    if (flag.isEnabled) return { ok: true, isEnabled: true, source: flag.source, institutionId };
  }
  return { ok: false, error: `Capability ${owners.join(' or ')} is disabled` };
}

hr_staffRouter.get('/lookups', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: hrFeatures,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

  const out = await listStaffLookups({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/staff', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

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
    archived: parsed.data.archived === undefined ? undefined : parsed.data.archived === 'true',
    sortBy: parsed.data.sortBy,
    sortDir: parsed.data.sortDir
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/staff/sensitive', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = sensitiveQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await getStaffSensitiveDetails({
    token,
    institutionId: parsed.data.institutionId,
    staffId: parsed.data.staffId,
    reason: parsed.data.reason
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/staff/workflow', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = workflowQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await getStaffWorkflow({
    token,
    institutionId: parsed.data.institutionId,
    staffId: parsed.data.staffId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/workflow/qualification/upsert', async (req, res) => {
  const parsed = qualificationUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await upsertStaffQualification(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.patch('/staff/workflow/qualification/deactivate', async (req, res) => {
  const parsed = qualificationDeactivateSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await deactivateStaffQualification(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/workflow/experience/upsert', async (req, res) => {
  const parsed = experienceUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await upsertStaffExperience(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.patch('/staff/workflow/experience/deactivate', async (req, res) => {
  const parsed = experienceDeactivateSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await deactivateStaffExperience(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/workflow/attendance/upsert', async (req, res) => {
  const parsed = attendanceUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await upsertStaffAttendanceSettings(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/workflow/leave/upsert', async (req, res) => {
  const parsed = leaveUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await upsertStaffLeaveBalance(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

function guardedRequest(handler:RequestHandler):RequestHandler {
  return (req,res,next)=>Promise.resolve(handler(req,res,next)).catch(error=>{
    console.error('staff_request_failed',{route:req.route.path,code:error?.code});
    if(res.headersSent)return next(error);
    res.status(503).json({ok:false,error:'Staff requests are temporarily unavailable. Please retry.'});
  });
}

hr_staffRouter.get('/staff/workflow/requests', guardedRequest(async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = workflowRequestsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: 'WORKFLOW_APPROVALS',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await listStaffWorkflowRequests({
    token,
    institutionId: parsed.data.institutionId,
    staffId: parsed.data.staffId,
    status: parsed.data.status
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
}));

hr_staffRouter.post('/staff/workflow/request/review', guardedRequest(async (req, res) => {
  const parsed = workflowRequestReviewSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'WORKFLOW_APPROVALS',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await reviewStaffWorkflowRequest(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
}));

hr_staffRouter.get('/leave/policies', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = leavePoliciesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: 'LEAVE_POLICY_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await listInstitutionLeavePolicies({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/leave/policies/upsert', async (req, res) => {
  const parsed = leavePolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'LEAVE_POLICY_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await upsertInstitutionLeavePolicy(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/leave/requests', guardedRequest(async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = leaveRequestsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await listStaffLeaveRequests({
    token,
    institutionId: parsed.data.institutionId,
    staffId: parsed.data.staffId,
    status: parsed.data.status
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
}));

hr_staffRouter.post('/leave/requests/apply', async (req, res) => {
  const parsed = leaveRequestApplySchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await applyStaffLeaveRequest(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/leave/requests/review', async (req, res) => {
  const parsed = leaveRequestReviewSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: parsed.data.decision==='CANCEL'?'STAFF_MANAGEMENT':'WORKFLOW_APPROVALS',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await reviewStaffLeaveRequest(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/upsert', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

  const out = await upsertStaffProfile(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/staff/photo/upload', async (req, res) => {
  const parsed = photoUploadSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

  const out = await uploadStaffPhoto(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/self/photo/upload', async (req, res) => {
  const parsed = photoUploadSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await uploadOwnStaffPhoto(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/self/workflow/document/upload', async (req, res) => {
  const parsed = workflowDocUploadSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await uploadOwnStaffWorkflowDocument(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.patch('/staff/status', async (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

  const out = await setStaffActive(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.patch('/staff/archive', async (req, res) => {
  const parsed = staffLifecycleSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await archiveStaffProfile(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.patch('/staff/restore', async (req, res) => {
  const parsed = staffLifecycleSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'STAFF_MANAGEMENT',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  const out = await restoreStaffProfile(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/validation-rules', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = validationRulesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const capability = await enforceCapability({
    token,
    featureCode: ['STAFF_MANAGEMENT', 'HR_SETTINGS'],
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

  res.set('Cache-Control','no-store');
  const out = await loadStaffValidationRules({
    token,
    campusId:parsed.data.campusId,registration:parsed.data.registration==='1',
    staffId:parsed.data.staffId,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/validation-rules/upsert', async (req, res) => {
  const parsed = validationRulesUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const capability = await enforceCapability({
    token: parsed.data.token,
    featureCode: 'HR_SETTINGS',
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);

  const out = await saveStaffValidationRules(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/ifsc/details', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = ifscQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await lookupIfscDetails({
    token,
    ifsc: parsed.data.ifsc
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/self/profile', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = selfProfileQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getOwnStaffProfile({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/self/workflow', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = selfWorkflowQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getOwnStaffWorkflow({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/self/profile/upsert', async (req, res) => {
  const parsed = selfProfileUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await updateOwnStaffProfile(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/self/leave-summary', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = selfWorkflowQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getOwnLeaveSummary({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.get('/tasks', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = selfWorkflowQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await listMyActionTasks({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

hr_staffRouter.post('/tasks/state', async (req, res) => {
  const parsed = taskStateSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await updateMyTaskState(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const capabilityStatusQuerySchema = z.object({
  featureCode: z.enum(hrFeatures),
  institutionId: z.string().uuid().optional()
});

hr_staffRouter.get('/capability-status', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = capabilityStatusQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const capability = await enforceCapability({
    token,
    featureCode: parsed.data.featureCode,
    targetInstitutionId: parsed.data.institutionId
  });
  if (!capability.ok) return res.status(statusFromError(capability.error)).json(capability);
  return res.json({
    ok: true,
    featureCode: parsed.data.featureCode,
    institutionId: capability.institutionId,
    isEnabled: capability.isEnabled,
    source: capability.source
  });
});
