import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { requireModuleAccess } from './_authz.js';
import {
  academicsServiceHealth,
  getCourseAttendancePolicyMappings,
  getSectionAttendancePolicyMappings,
  getCourseSubjectMappings,
  getSectionAssignmentComposer,
  getSectionAssignments,
  listInstitutionSectionAssignmentRoles,
  listSoftwareSectionAssignmentRoles,
  listClassSections,
  listTeacherCandidates,
  upsertClassSection,
  upsertCourseAttendancePolicyMapping,
  upsertSectionAttendancePolicyMapping,
  upsertCourseSubjectMappings,
  upsertInstitutionSectionAssignmentRoles,
  upsertSectionAssignments,
  upsertSectionRoleAssignments,
  upsertSoftwareSectionAssignmentRoles
} from '../services/academics-service.js';

export const academicsRouter = Router();

academicsRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'academics',
    viewAnyOf: ['academics.view', 'academics.manage', 'access_control.manage'],
    manageAnyOf: ['academics.manage', 'access_control.manage']
  });
  if (!gate) return;
  const health = await academicsServiceHealth();
  res.json({
    ...health,
    ok: true,
    module: 'academics',
    canManage: gate.canManage
  });
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

const sectionsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  courseId: z.string().uuid().optional(),
  search: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
  isActive: z.enum(['true', 'false']).optional()
});

academicsRouter.get('/sections', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = sectionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listClassSections({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    academicYearId: parsed.data.academicYearId,
    courseId: parsed.data.courseId,
    search: parsed.data.search,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true'
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  campusId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  courseId: z.string().uuid(),
  sectionName: z.string().min(1).max(80),
  sortOrder: z.coerce.number().int().min(1).max(9999).optional(),
  isActive: z.boolean().optional()
});

academicsRouter.post('/sections/upsert', async (req, res) => {
  const parsed = sectionUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertClassSection(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const teacherCandidatesQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  search: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

academicsRouter.get('/teacher-candidates', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = teacherCandidatesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listTeacherCandidates({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    search: parsed.data.search,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionAssignmentsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid()
});

academicsRouter.get('/section-assignments', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = sectionAssignmentsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getSectionAssignments({
    token,
    institutionId: parsed.data.institutionId,
    sectionId: parsed.data.sectionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionAssignmentsUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid(),
  classTeacherStaffId: z.string().uuid().optional(),
  classCoordinatorStaffId: z.string().uuid().optional(),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  remarks: z.string().max(1000).optional()
});

academicsRouter.post('/section-assignments/upsert', async (req, res) => {
  const parsed = sectionAssignmentsUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertSectionAssignments(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const courseSubjectMapQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  courseId: z.string().uuid()
});

academicsRouter.get('/course-subject-mappings', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = courseSubjectMapQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getCourseSubjectMappings({
    token,
    institutionId: parsed.data.institutionId,
    courseId: parsed.data.courseId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const courseSubjectMapUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  courseId: z.string().uuid(),
  subjectIds: z.array(z.string().uuid()).default([])
});

academicsRouter.post('/course-subject-mappings/upsert', async (req, res) => {
  const parsed = courseSubjectMapUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertCourseSubjectMappings(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const courseAttendancePolicyQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  courseId: z.string().uuid()
});

academicsRouter.get('/course-attendance-policy-mappings', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = courseAttendancePolicyQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getCourseAttendancePolicyMappings({
    token,
    institutionId: parsed.data.institutionId,
    courseId: parsed.data.courseId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const courseAttendancePolicyUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  courseId: z.string().uuid(),
  policyId: z.string().uuid().nullable().optional()
});

academicsRouter.post('/course-attendance-policy-mappings/upsert', async (req, res) => {
  const parsed = courseAttendancePolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertCourseAttendancePolicyMapping(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionAttendancePolicyQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

academicsRouter.get('/section-attendance-policy-mappings', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = sectionAttendancePolicyQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getSectionAttendancePolicyMappings({
    token,
    institutionId: parsed.data.institutionId,
    sectionId: parsed.data.sectionId,
    attendanceDate: parsed.data.attendanceDate
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionAttendancePolicyUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid(),
  policyId: z.string().uuid().nullable().optional(),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isActive: z.boolean().optional()
});

academicsRouter.post('/section-attendance-policy-mappings/upsert', async (req, res) => {
  const parsed = sectionAttendancePolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertSectionAttendancePolicyMapping(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

academicsRouter.get('/section-assignment-roles/software', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await listSoftwareSectionAssignmentRoles({ token });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const softwareRoleUpsertSchema = z.object({
  token: z.string().min(10),
  roles: z
    .array(
      z.object({
        softwareRoleId: z.string().uuid().optional(),
        roleCode: z.string().min(1).max(120),
        displayName: z.string().min(1).max(160),
        roleType: z.enum(['GENERAL', 'SUBJECT']),
        sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional()
      })
    )
    .min(1)
});

academicsRouter.post('/section-assignment-roles/software/upsert', async (req, res) => {
  const parsed = softwareRoleUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertSoftwareSectionAssignmentRoles(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const institutionRoleQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

academicsRouter.get('/section-assignment-roles/institution', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = institutionRoleQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await listInstitutionSectionAssignmentRoles({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const institutionRoleUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  roles: z
    .array(
      z.object({
        softwareRoleId: z.string().uuid(),
        displayName: z.string().max(160).optional(),
        sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
        isEnabled: z.boolean().optional(),
        isActive: z.boolean().optional()
      })
    )
    .min(1)
});

academicsRouter.post('/section-assignment-roles/institution/upsert', async (req, res) => {
  const parsed = institutionRoleUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertInstitutionSectionAssignmentRoles(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionAssignmentComposerQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid()
});

academicsRouter.get('/section-assignments/composer', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = sectionAssignmentComposerQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getSectionAssignmentComposer({
    token,
    institutionId: parsed.data.institutionId,
    sectionId: parsed.data.sectionId
  });
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const sectionAssignmentComposerUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid(),
  assignments: z
    .array(
      z.object({
        softwareRoleId: z.string().uuid(),
        institutionSubjectId: z.string().uuid().optional(),
        staffId: z.string().uuid().optional()
      })
    )
    .default([]),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  remarks: z.string().max(1000).optional()
});

academicsRouter.post('/section-assignments/composer/upsert', async (req, res) => {
  const parsed = sectionAssignmentComposerUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertSectionRoleAssignments(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});
