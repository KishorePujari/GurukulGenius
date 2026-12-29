import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import {
  addNoticeAttachment,
  archiveNotice,
  getNoticeDetail,
  listNotices,
  listNoticeLookups,
  publishNotice,
  recordNoticeReceipt,
  upsertNotice
} from '../services/notices-service.js';

export const noticesRouter = Router();
noticesRouter.use((_req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  next();
});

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
  board:z.literal('1').optional(),studentId:z.string().uuid().optional(),
  timing:z.enum(['scheduled','draft','expired','live']).optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  search: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(200).optional()
});

const lookupsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional()
});

const detailQuerySchema = z.object({
  tracking:z.literal('1').optional(),
  institutionId: z.string().uuid().optional()
});

const upsertSchema = z.object({
  token: z.string().min(10),
  noticeId: z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  title: z.string().min(3).max(200),
  contentText: z.string().max(10000).optional(),
  priorityLevel:z.enum(['LOW','NORMAL','HIGH','URGENT']).optional(),
  sectionIds:z.array(z.string().uuid()).max(500).optional(),
  pinned:z.boolean().optional(),
  sendAt:z.string().datetime({offset:true}).optional(),
  visibleUntil: z.string().max(64).optional(),
  requiresAcknowledgement: z.boolean().optional(),
  targetRoles: z.array(z.string().max(64)).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional()
});

const statusBodySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  noticeId: z.string().uuid()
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
  fileDataUrl: z.string().max(20_000_000).optional(),
  storageProvider: z.string().max(80).optional()
});

const receiptSchema=statusBodySchema.extend({
  studentId:z.string().uuid().optional(),revision:z.string().uuid(),action:z.enum(['read','acknowledge'])
});
noticesRouter.post('/receipt',async(req,res,next)=>{
  const parsed=receiptSchema.safeParse(req.body);
  if(!parsed.success)return sendZodValidationError(res,parsed.error,'body');
  try{
    const out=await recordNoticeReceipt(parsed.data);
    return res.status(out.ok?200:statusFromError(out.error)).json(out);
  }catch(error){next(error);}
});

noticesRouter.get('/lookups', async (req, res, next) => {
  try {
    const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
    if (!token) return sendBadRequest(res, 'Token is required', 'token');
    const parsed = lookupsQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

    const out = await listNoticeLookups({ token, ...parsed.data });
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});

noticesRouter.get('/', async (req, res, next) => {
  try {
    const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
    if (!token) return sendBadRequest(res, 'Token is required', 'token');
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

    const out = await listNotices({ token, ...parsed.data });
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});

noticesRouter.get('/:id', async (req, res, next) => {
  try {
    const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
    if (!token) return sendBadRequest(res, 'Token is required', 'token');
    const parsed = detailQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
    const noticeId = String(req.params.id || '').trim();
    if (!z.string().uuid().safeParse(noticeId).success) return sendBadRequest(res, 'Invalid notice id', 'id');

    const out = await getNoticeDetail({
      token,
      institutionId: parsed.data.institutionId,tracking:parsed.data.tracking,
      noticeId
    });
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});

noticesRouter.post('/upsert', async (req, res, next) => {
  try {
    const parsed = upsertSchema.safeParse(req.body);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

    const out = await upsertNotice(parsed.data);
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});

noticesRouter.post('/publish', async (req, res, next) => {
  try {
    const parsed = statusBodySchema.safeParse(req.body);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

    const out = await publishNotice(parsed.data);
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});

noticesRouter.post('/archive', async (req, res, next) => {
  try {
    const parsed = statusBodySchema.safeParse(req.body);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

    const out = await archiveNotice(parsed.data);
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});

noticesRouter.post('/:id/attachments', async (req, res, next) => {
  try {
    const noticeId = String(req.params.id || '').trim();
    if (!z.string().uuid().safeParse(noticeId).success) return sendBadRequest(res, 'Invalid notice id', 'id');

    const parsed = attachmentUpsertSchema.safeParse(req.body);
    if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

    const out = await addNoticeAttachment({
      token: parsed.data.token,
      institutionId: parsed.data.institutionId,
      noticeId,
      fileName: parsed.data.fileName,
      fileType: parsed.data.fileType,
      mimeType: parsed.data.mimeType,
      fileUrl: parsed.data.fileUrl,
      fileDataUrl: parsed.data.fileDataUrl,
      begin:parsed.data.begin,ticket:parsed.data.ticket,
      sourceHash:parsed.data.sourceHash,part:parsed.data.part,
      storageProvider: parsed.data.storageProvider
    });
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error){next(error);}
});
