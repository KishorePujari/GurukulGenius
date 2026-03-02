import { Router } from 'express';
import { z } from 'zod';
import { requireModuleAccess } from './_authz.js';
import {
  archiveStudent,
  getStudentSensitiveDetails,
  listStudentLookups,
  listStudents,
  restoreStudent,
  studentsServiceHealth,
  upsertStudent
} from '../services/students-service.js';

export const studentsRouter = Router();

const lookupsQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

const listQuerySchema = z.object({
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
  payload: z.record(z.unknown())
});
const lifecycleSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid()
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

function statusFromError(error: string): number {
  const text = String(error || '').toLowerCase();
  if (text.includes('not allowed') || text.includes('authorized') || text.includes('permission')) return 403;
  if (text.includes('token') || text.includes('expired') || text.includes('unauthorized')) return 401;
  if (text.includes('required') || text.includes('invalid')) return 400;
  return 400;
}

studentsRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'students',
    viewAnyOf: ['students.view', 'students.manage', 'access_control.manage'],
    manageAnyOf: ['students.manage', 'access_control.manage']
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
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listStudentLookups({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.get('/list', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listStudents({
    token,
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

studentsRouter.get('/sensitive', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });
  const parsed = sensitiveQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });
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
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  const out = await archiveStudent(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.patch('/restore', async (req, res) => {
  const parsed = lifecycleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  const out = await restoreStudent(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

studentsRouter.post('/upsert', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertStudent({
    token: parsed.data.token,
    payload: parsed.data.payload as Record<string, unknown>
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});
