import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import {
  acknowledgeCircular,
  getCircularCompliance,
  getCircularDetail,
  getCircularResponses,
  listCircularLookups,
  listCirculars,
  publishCircular,
  remindCircular,
  submitCircularResponse,
  upsertCircular
} from '../services/circulars-service.js';

export const circularsRouter = Router();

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
  if (text.includes('not found')) return 404;
  return 400;
}

const listQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  circularType: z.string().max(40).optional(),
  search: z.string().max(200).optional(),
  bucket:z.enum(['approval','scheduled','drafts','pending','completed']).optional(),
  forMe: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(200).optional()
});

circularsRouter.get('/', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listCirculars({ token, ...parsed.data });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const lookupsQuerySchema = z.object({
  directory:z.string().max(100).optional(),sections:z.string().max(4000).refine(v=>!v||v.split(',').every(id=>z.string().uuid().safeParse(id).success)).optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional()
});

circularsRouter.get('/lookups', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listCircularLookups({ token, ...parsed.data });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const upsertSchema = z.object({
  revision:z.number().int().positive().optional(),sectionIds:z.array(z.string().uuid()).max(100).optional(),
  learnerIds:z.array(z.string().uuid()).max(500).optional(),groupName:z.string().trim().max(60).optional(),
  sendAt:z.string().datetime().optional(),expiresAt:z.string().datetime().optional(),pinned:z.boolean().optional(),
  privatePoll:z.boolean().optional(),bothGuardians:z.boolean().optional(),allowChanges:z.boolean().optional(),
  files:z.array(z.object({name:z.string().trim().min(1).max(180),data:z.string().max(16777400)})).max(8).optional(),
  token: z.string().min(10),
  circularId: z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  title: z.string().min(3).max(200),
  contentText: z.string().max(10000).optional(),
  circularType:z.enum(['INFORMATION','ACKNOWLEDGEMENT','CONSENT','POLL','REGISTRATION','FEEDBACK','QUANTITY']).optional(),
  priorityLevel: z.string().max(20).optional(),
  responseMode:z.enum(['NONE','ACKNOWLEDGE','YES_NO','SINGLE_SELECT','MULTI_SELECT','FREE_TEXT','QUANTITY','CONSENT']).optional(),
  dueAt: z.string().max(64).optional(),
  requiresAcknowledgement: z.boolean().optional(),
  requiresResponse: z.boolean().optional(),
  responseOptions: z
    .array(
      z.object({
        optionCode: z.string().max(64).optional(),
        optionLabel: z.string().min(1).max(200),
        sortOrder: z.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional()
      })
    )
    .optional(),
  targetRoles: z.array(z.string().max(64)).optional(),
  targetProfileIds: z.array(z.string().uuid()).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional()
});

circularsRouter.post('/upsert', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertCircular(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const publishSchema = z.object({
  revision:z.number().int().positive().optional(),withdraw:z.boolean().optional(),
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  circularId: z.string().uuid().optional(),
  policy:z.object({teacherApproval:z.boolean(),reminders:z.boolean()}).optional()
}).refine(v=>v.policy?!v.circularId&&!v.withdraw:!!v.circularId);

circularsRouter.post('/publish', async (req, res) => {
  const parsed = publishSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await publishCircular(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const detailQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional()
});

circularsRouter.get('/:id', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = detailQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const circularId = String(req.params.id || '').trim();
  if (!z.string().uuid().safeParse(circularId).success) return sendBadRequest(res, 'Circular id is required', 'id');

  const out = await getCircularDetail({
    token,
    institutionId: parsed.data.institutionId,
    studentId: parsed.data.studentId,
    circularId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const ackSchema = z.object({
  studentId:z.string().uuid().optional(),
  readOnly:z.boolean().optional(),revision:z.number().int().positive().optional(),
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  circularId: z.string().uuid(),
  remarks: z.string().max(1000).optional()
});

circularsRouter.post('/acknowledge', async (req, res) => {
  const parsed = ackSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await acknowledgeCircular(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const complianceQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(200).optional()
});

circularsRouter.get('/compliance/list', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = complianceQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getCircularCompliance({ token, ...parsed.data });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const responseSchema = z.object({
  revision:z.number().int().positive().optional(),
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  circularId: z.string().uuid(),
  responseMode: z.enum(['YES_NO', 'SINGLE_SELECT', 'MULTI_SELECT', 'FREE_TEXT', 'QUANTITY', 'CONSENT']),
  yesNoValue: z.boolean().optional(),
  selectedOptionId: z.string().uuid().optional(),
  freeTextValue: z.string().max(10000).optional(),
  quantityValue: z.number().optional(),
  consentValue: z.boolean().optional(),
  multiSelectOptionIds: z.array(z.string().uuid()).optional()
});

circularsRouter.post('/response', async (req, res) => {
  const parsed = responseSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await submitCircularResponse(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const remindSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  circularId: z.string().uuid(),
  targetProfileIds: z.array(z.string().uuid()).optional()
});

circularsRouter.post('/remind', async (req, res) => {
  const parsed = remindSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await remindCircular(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const responsesQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(200).optional()
});

circularsRouter.get('/:id/responses', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = responsesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const circularId = String(req.params.id || '').trim();
  if (!z.string().uuid().safeParse(circularId).success) return sendBadRequest(res, 'Circular id is required', 'id');

  const out = await getCircularResponses({
    token,
    institutionId: parsed.data.institutionId,
    circularId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});
