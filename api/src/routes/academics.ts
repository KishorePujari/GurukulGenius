import { Router } from 'express';
import { z } from 'zod';
import { requireModuleAccess } from './_authz.js';
import {
  academicsServiceHealth,
  getSectionAssignments,
  listClassSections,
  listTeacherCandidates,
  upsertClassSection,
  upsertSectionAssignments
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
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = sectionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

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
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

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
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = teacherCandidatesQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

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
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = sectionAssignmentsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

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
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertSectionAssignments(parsed.data);
  if (!out.ok) {
    const status = out.error.toLowerCase().includes('not allowed') || out.error.toLowerCase().includes('not authorized') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});
