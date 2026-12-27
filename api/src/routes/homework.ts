import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import {
  addHomeworkAttachment,
  getHomeworkAnalytics,
  getHomeworkCalendar,
  getHomeworkDetail,
  listHomework,
  listHomeworkLookups,
  listHomeworkReadLog,
  upsertHomework
} from '../services/homework-service.js';

export const homeworkRouter = Router();

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

function statusFromError(error: string): number {
  const text = String(error || '').toLowerCase();
  if (text.includes('not allowed') || text.includes('not authorized') || text.includes('permission')) return 403;
  if (text.includes('token') || text.includes('expired') || text.includes('unauthorized')) return 401;
  if (text.includes('required') || text.includes('invalid')) return 400;
  return 400;
}

homeworkRouter.get('/', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = homeworkListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listHomework({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    sectionId: parsed.data.sectionId,
    subjectId: parsed.data.subjectId,
    studentId: parsed.data.studentId,
    status: parsed.data.status,
    dueFrom: parsed.data.dueFrom,
    dueTo: parsed.data.dueTo,
    search: parsed.data.search,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const lookupsQuerySchema = z.object({
  wardsOnly: z.literal('1').optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional()
});

homeworkRouter.get('/lookups', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listHomeworkLookups({
    token,
    wardsOnly: parsed.data.wardsOnly==='1',
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    academicYearId: parsed.data.academicYearId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const homeworkListQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']).optional(),
  dueFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().max(160).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

import {action,publishing,workflow} from '../services/homework-workflow.js';
import {SetupConflict} from '../repositories/onboarding.js';
homeworkRouter.post('/workflow',async(req,res,next)=>{
  res.set('Cache-Control','no-store');
  const parsed=action.safeParse(req.body);
  if(!parsed.success)return sendZodValidationError(res,parsed.error,'body');
  const token=resolveToken(req)||String(req.body.token||'');
  if(!token)return res.status(401).json({ok:false,error:'Authentication required'});
  try{return res.json(await workflow(token,parsed.data));}
  catch(e){
    if(e instanceof SetupConflict)return res.status(statusFromError(e.message)).json({ok:false,error:e.message});
    next(e);
  }
});
const upsertSchema = z.object({
  ...publishing,
  token: z.string().min(10),
  homeworkId: z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid(),
  sectionId: z.string().uuid(),
  subjectId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  contentLanguageCode: z.string().max(16).optional(),
  secondaryLanguageCode: z.string().max(16).nullable().optional(),
  assignmentType: z.enum(['WRITTEN', 'WORKSHEET', 'PROJECT', 'QUIZ', 'PRACTICAL', 'READING', 'CUSTOM']).optional(),
  difficultyLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  estimatedTimeMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  maxMarks: z.coerce.number().min(0).max(1000).nullable().optional(),
  dueAt: z.string().min(10).nullish(),
  allowResubmission: z.boolean().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']).optional()
});

homeworkRouter.post('/upsert', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertHomework(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const homeworkCalendarQuerySchema = z.object({
  studentId:z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional()
});

homeworkRouter.get('/calendar', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = homeworkCalendarQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getHomeworkCalendar({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    sectionId: parsed.data.sectionId,
    subjectId: parsed.data.subjectId,
    studentId:parsed.data.studentId,
    month: parsed.data.month
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const homeworkAnalyticsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  subjectId: z.string().uuid().optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

homeworkRouter.get('/analytics', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = homeworkAnalyticsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await getHomeworkAnalytics({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    sectionId: parsed.data.sectionId,
    subjectId: parsed.data.subjectId,
    fromDate: parsed.data.fromDate,
    toDate: parsed.data.toDate
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const homeworkDetailQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

homeworkRouter.get('/:id', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = homeworkDetailQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const homeworkId = String(req.params.id || '').trim();
  if (!homeworkId) return sendBadRequest(res, 'Homework id is required', 'id');

  const out = await getHomeworkDetail({
    token,
    institutionId: parsed.data.institutionId,
    homeworkId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const homeworkReadLogQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

homeworkRouter.get('/:id/read-log', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = homeworkReadLogQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const homeworkId = String(req.params.id || '').trim();
  if (!homeworkId) return sendBadRequest(res, 'Homework id is required', 'id');
  const out = await listHomeworkReadLog({
    token,
    institutionId: parsed.data.institutionId,
    homeworkId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

import {transferFields} from '../services/managed-files.js';
const attachmentUpsertSchema = z.object({
  ...transferFields,
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  fileName: z.string().min(1).max(240),
  fileType: z.string().max(80).optional(),
  mimeType: z.string().max(160).optional(),
  fileUrl: z.string().max(1000).optional(),
  fileDataUrl: z.string().max(15_000_000).optional(),
  fileKey: z.string().max(1000).optional(),
  storageProvider: z.string().max(80).optional(),
  bucketName: z.string().max(180).optional(),
  versionId: z.string().max(180).optional()
});

homeworkRouter.post('/:id/attachments', async (req, res) => {
  const homeworkId = String(req.params.id || '').trim();
  if (!homeworkId) return sendBadRequest(res, 'Homework id is required', 'id');

  const parsed = attachmentUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await addHomeworkAttachment({
    token: parsed.data.token,
    institutionId: parsed.data.institutionId,
    homeworkId,
    fileName: parsed.data.fileName,
    fileType: parsed.data.fileType,
    mimeType: parsed.data.mimeType,
    fileUrl: parsed.data.fileUrl,
    fileDataUrl: parsed.data.fileDataUrl,
    begin:parsed.data.begin,ticket:parsed.data.ticket,
    fileKey: parsed.data.fileKey,
    storageProvider: parsed.data.storageProvider,
    bucketName: parsed.data.bucketName,
    versionId: parsed.data.versionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});
