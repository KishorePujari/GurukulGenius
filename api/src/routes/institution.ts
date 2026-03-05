import { Router } from 'express';
import { z } from 'zod';
import {
  getCampusCourseStructure,
  listCampuses,
  listInstitutionAcademicYears,
  listInstitutions,
  setInstitutionCurrentAcademicYear,
  setCampusActive,
  setInstitutionActive,
  uploadInstitutionLogo,
  upsertInstitutionAcademicYear,
  upsertCampus,
  upsertInstitution
} from '../services/institution-service.js';

export const institutionRouter = Router();

institutionRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'institution', message: 'ready' });
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

const institutionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().optional(),
  isActive: z.enum(['true', 'false']).optional()
});

institutionRouter.get('/institutions', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = institutionListQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listInstitutions({
    token,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    search: parsed.data.search,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true'
  });
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const institutionUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  title: z.string().max(120).optional(),
  shortTitle: z.string().max(60).optional(),
  legalName: z.string().max(200).optional(),
  tagline: z.string().max(200).optional(),
  logoUrl: z.string().max(500).optional(),
  faviconUrl: z.string().max(500).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  themeJson: z.record(z.any()).optional(),
  pdfWatermarkText: z.string().max(200).optional(),
  defaultLanguage: z.string().max(10).optional(),
  timezone: z.string().min(2).max(120).optional(),
  currencyCode: z.string().max(10).optional(),
  otpLoginEnabled: z.boolean().optional(),
  isActive: z.boolean().optional(),
  enabledBoardIds: z.array(z.string().uuid()).max(200).optional()
});

institutionRouter.post('/institutions/upsert', async (req, res) => {
  const parsed = institutionUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertInstitution(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const institutionLogoUploadSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  fileName: z.string().max(120).optional(),
  mimeType: z.string().min(3).max(80),
  dataBase64: z.string().min(20)
});

institutionRouter.post('/institutions/logo/upload', async (req, res) => {
  const parsed = institutionLogoUploadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await uploadInstitutionLogo(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const institutionStatusSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid(),
  isActive: z.boolean()
});

institutionRouter.patch('/institutions/status', async (req, res) => {
  const parsed = institutionStatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await setInstitutionActive(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const campusListQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().optional()
});

institutionRouter.get('/campuses', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = campusListQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listCampuses({ token, ...parsed.data });
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const academicYearsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  includeInactive: z.union([z.literal('true'), z.literal('false')]).optional()
});

institutionRouter.get('/academic-years', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = academicYearsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await listInstitutionAcademicYears({
    token,
    institutionId: parsed.data.institutionId,
    includeInactive: parsed.data.includeInactive === 'true'
  });
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const academicYearUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  yearCode: z.string().min(3).max(20),
  displayName: z.string().max(80).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isCurrent: z.boolean().optional(),
  isActive: z.boolean().optional()
});

institutionRouter.post('/academic-years/upsert', async (req, res) => {
  const parsed = academicYearUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertInstitutionAcademicYear(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const academicYearCurrentSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid()
});

institutionRouter.post('/academic-years/set-current', async (req, res) => {
  const parsed = academicYearCurrentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await setInstitutionCurrentAcademicYear(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const campusUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  campusPrintLabel: z.string().max(120).optional(),
  receiptPrefix: z.string().max(20).optional(),
  certificatePrefix: z.string().max(20).optional(),
  addressLine1: z.string().max(200).optional(),
  addressLine2: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  postalCode: z.string().max(20).optional(),
  country: z.string().max(80).optional(),
  contactPhone: z.string().max(30).optional(),
  contactEmail: z.string().max(120).optional(),
  websiteUrl: z.string().max(300).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  isActive: z.boolean().optional(),
  enabledCourseIds: z.array(z.string().uuid()).max(400).optional(),
  courseSections: z.array(
    z.object({
      courseId: z.string().uuid(),
      sectionNames: z.array(z.string().min(1).max(80)).max(50)
    })
  ).max(400).optional()
});

institutionRouter.post('/campuses/upsert', async (req, res) => {
  const parsed = campusUpsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await upsertCampus(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const campusCourseStructureQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid(),
  academicYearId: z.string().uuid()
});

institutionRouter.get('/campuses/course-structure', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const parsed = campusCourseStructureQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid query params' });

  const out = await getCampusCourseStructure({ token, ...parsed.data });
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const campusStatusSchema = z.object({
  token: z.string().min(10),
  campusId: z.string().uuid(),
  institutionId: z.string().uuid().optional(),
  isActive: z.boolean()
});

institutionRouter.patch('/campuses/status', async (req, res) => {
  const parsed = campusStatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: 'Invalid request payload' });

  const out = await setCampusActive(parsed.data);
  if (!out.ok) {
    const status = out.error.includes('allowed') ? 403 : 400;
    return res.status(status).json(out);
  }
  return res.json(out);
});
