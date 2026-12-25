import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { requireModuleAccess } from './_authz.js';
import {
  archiveStudent,
  getStudentFieldPolicyBoard,
  getStudentFieldPolicyEffective,
  getStudentFieldPolicyInstitution,
  getStudentFieldPolicySoftware,
  getStudentSensitiveDetails,
  listStudentLookups,
  listStudents,
  restoreStudent,
  studentsServiceHealth,
  upsertStudentFieldPolicyBoard,
  upsertStudentFieldPolicyInstitution,
  upsertStudentFieldPolicySoftware,
  upsertStudent
} from '../services/students-service.js';

export const studentsRouter = Router();

const lookupsQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const listQuerySchema = z.object({
  sectionId: z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional(),
  search: z.string().max(240).optional(),
  campusId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  isActive: z.enum(['true', 'false']).optional(),
  archived: z.enum(['true', 'false']).optional()
});
const sensitiveQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid(),
  reason: z.string().min(8).max(400)
});

const upsertSchema = z.object({
  token: z.string().min(10),
  payload: z.object({
    studentId:z.string().uuid().optional(),institutionId:z.string().uuid().optional(),
    campusId:z.string().uuid().optional(),
    academic:z.object({
      campusId:z.string().uuid().or(z.literal('')).optional(),
      academicYearId:z.string().uuid().or(z.literal('')).nullish(),
      courseId:z.string().uuid().or(z.literal('')).nullish(),
      campusCourseOfferingId:z.string().uuid().or(z.literal('')).nullish(),
      sectionId:z.string().uuid().or(z.literal('')).nullish()
    }).passthrough().optional()
  }).passthrough()
});
const lifecycleSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid()
});

const fieldPolicyGetSchema = z.object({
  institutionId: z.string().uuid().optional(),
  boardId: z.string().uuid().optional()
});

const softwareFieldPolicyUpsertSchema = z.object({
  token: z.string().min(10),
  rules: z.array(
    z.object({
      fieldKey: z.string().min(1),
      visible: z.boolean().optional(),
      required: z.boolean().optional(),
      editable: z.boolean().optional(),
      defaultValueJson: z.record(z.any()).nullable().optional(),
      validationRuleJson: z.record(z.any()).nullable().optional()
    })
  ).min(1)
});

const institutionFieldPolicyUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  rules: z.array(
    z.object({
      fieldKey: z.string().min(1),
      visibleOverride: z.boolean().nullable().optional(),
      requiredOverride: z.boolean().nullable().optional(),
      editableOverride: z.boolean().nullable().optional(),
      defaultValueOverrideJson: z.record(z.any()).nullable().optional(),
      validationRuleOverrideJson: z.record(z.any()).nullable().optional()
    })
  ).min(1)
});

const boardFieldPolicyUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  boardId: z.string().uuid(),
  rules: z.array(
    z.object({
      fieldKey: z.string().min(1),
      visibleOverride: z.boolean().nullable().optional(),
      requiredOverride: z.boolean().nullable().optional(),
      editableOverride: z.boolean().nullable().optional(),
      defaultValueOverrideJson: z.record(z.any()).nullable().optional(),
      validationRuleOverrideJson: z.record(z.any()).nullable().optional()
    })
  ).min(1)
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

function statusFromError(error: string): number {
  const text = String(error || '').toLowerCase();
  if(text.includes('not found'))return 404;
  if(text.startsWith('only company roles'))return 403;
  if (text.includes('not allowed') || text.includes('authorized') || text.includes('permission')) return 403;
  if (text.includes('token') || text.includes('expired') || text.includes('unauthorized')) return 401;
  if (text.includes('required') || text.includes('invalid')) return 400;
  return 400;
}

studentsRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'students',
    viewAnyOf: ['students.view', 'students.manage'],
    manageAnyOf: ['students.manage']
  });
  if (!gate) return;
  const health = await studentsServiceHealth();
  res.json({
    ...health,
    module: 'students',
    message: 'students module online',
    canManage: gate.canManage
  });
});

studentsRouter.get('/lookups', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listStudentLookups({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/list', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listStudents({
    token,
    sectionId: parsed.data.sectionId,
    institutionId: parsed.data.institutionId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    search: parsed.data.search,
    campusId: parsed.data.campusId,
    academicYearId: parsed.data.academicYearId,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true',
    archived: parsed.data.archived === undefined ? undefined : parsed.data.archived === 'true'
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/field-policy/software', async (req, res) => {
  res.set('Cache-Control','no-store');
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const out = await getStudentFieldPolicySoftware({ token });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.put('/field-policy/software', async (req, res) => {
  const parsed = softwareFieldPolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertStudentFieldPolicySoftware(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/field-policy/institution', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = fieldPolicyGetSchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getStudentFieldPolicyInstitution({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.put('/field-policy/institution', async (req, res) => {
  const parsed = institutionFieldPolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertStudentFieldPolicyInstitution(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/field-policy/boards', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = fieldPolicyGetSchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getStudentFieldPolicyBoard({
    token,
    institutionId: parsed.data.institutionId,
    boardId: parsed.data.boardId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.put('/field-policy/boards', async (req, res) => {
  const parsed = boardFieldPolicyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await upsertStudentFieldPolicyBoard(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/field-policy/effective', async (req, res) => {
  res.set('Cache-Control','no-store');
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = fieldPolicyGetSchema.extend({campusId:z.string().uuid().optional()}).safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getStudentFieldPolicyEffective({
    token,
    campusId: parsed.data.campusId,
    institutionId: parsed.data.institutionId,
    boardId: parsed.data.boardId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/sensitive', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = sensitiveQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getStudentSensitiveDetails({
    token,
    institutionId: parsed.data.institutionId,
    studentId: parsed.data.studentId,
    reason: parsed.data.reason
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.patch('/archive', async (req, res) => {
  const parsed = lifecycleSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await archiveStudent(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.patch('/restore', async (req, res) => {
  const parsed = lifecycleSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await restoreStudent(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.post('/upsert', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertStudent({
    token: parsed.data.token,
    payload: parsed.data.payload as Record<string, unknown>
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});
