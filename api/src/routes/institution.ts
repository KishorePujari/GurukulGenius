import {profileFields,institutionType,activationMethod} from '../services/institution-profile.js';
import { Router } from 'express';
import { initialSetupSchema } from '../services/institution-setup.js';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { statusFromAccessError } from './_status.js';
import {
  getCampusCourseStructure,
  campusAccess,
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

import {setup,setupInput,SetupDenied} from '../services/campus-setup.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {resolveTenantAccessFromToken} from '../services/tenant-access-service.js';

export const institutionRouter = Router();

institutionRouter.post('/campus-setup',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const {token,...body}=req.body??{};
  const parsed=setupInput.safeParse(body);
  if(!parsed.success)return sendZodValidationError(res,parsed.error,'body');
  try{
    const input=parsed.data;
    const auth=await resolveTenantAccessFromToken({token:resolveToken(req)||(typeof token==='string'?token:''),
      targetInstitutionId:input.institutionId,targetCampusId:input.campusId});
    if(!auth.ok)throw new SetupDenied();
    return res.json({ok:true,...await setup(auth.access,input)});
  }catch(e){
    if(e instanceof SetupDenied)return res.status(403).json({ok:false,error:'Campus setup unavailable for this account.'});
    if(e instanceof SetupConflict)return res.status(409).json({ok:false,error:e.message});
    console.error('campus_setup_failed',{code:(e as {code?:string}).code});
    return res.status(503).json({ok:false,error:'Unable to check setup. Please try again.'});
  }
});

institutionRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'institution', message: 'ready' });
});

function resolveToken(req: { headers: Record<string, unknown>; query: Record<string, unknown> }): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

const institutionListQuerySchema = z.object({
  institutionId:z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().optional(),
  isActive: z.enum(['true', 'false']).optional()
});

institutionRouter.get('/institutions', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = institutionListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listInstitutions({
    token,
    institutionId:parsed.data.institutionId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    search: parsed.data.search,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true'
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const institutionUpsertSchema = profileFields.extend({
  draft:z.object({id:z.string().uuid(),revision:z.number().int().positive()}).strict().optional(),
  initialSetup: initialSetupSchema.optional(),
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  institutionType: institutionType.optional(),
  importActivation: activationMethod.optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  enabledBoardIds: z.array(z.string().uuid()).max(200).optional()
}).strip();

institutionRouter.post('/institutions/upsert', async (req, res) => {
  const parsed = institutionUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertInstitution(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await uploadInstitutionLogo(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const institutionStatusSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid(),
  isActive: z.boolean()
});

institutionRouter.patch('/institutions/status', async (req, res) => {
  const parsed = institutionStatusSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await setInstitutionActive(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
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
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = campusListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listCampuses({ token, ...parsed.data });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const academicYearsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  includeInactive: z.union([z.literal('true'), z.literal('false')]).optional()
});

institutionRouter.get('/academic-years', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = academicYearsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listInstitutionAcademicYears({
    token,
    institutionId: parsed.data.institutionId,
    includeInactive: parsed.data.includeInactive === 'true'
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const academicYearUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  yearCode: z.string().trim().min(1).max(20).regex(/^\S+$/),
  displayName: z.string().max(80).optional(),
  startDate: z.string().date().optional(),
  endDate: z.string().date().optional(),
  isCurrent: z.boolean().optional(),
  isActive: z.boolean().optional()
});

institutionRouter.post('/academic-years/upsert', async (req, res) => {
  const parsed = academicYearUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertInstitutionAcademicYear(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const academicYearCurrentSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid()
});

institutionRouter.post('/academic-years/set-current', async (req, res) => {
  const parsed = academicYearCurrentSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await setInstitutionCurrentAcademicYear(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const campusUpsertSchema = z.object({
  district:z.string().trim().max(100).optional(),
  staged:z.boolean().optional(),
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(40).optional(),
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
  boardIds: z.array(z.string().uuid()).max(50).nullable().optional(),
  courseSections: z.array(
    z.object({
      courseId: z.string().uuid(),
      sectionNames: z.array(z.string().min(1).max(80)).max(50)
    })
  ).max(400).optional()
});

institutionRouter.post('/campuses/postal',async(req,res,next)=>{
  const parsed=z.object({token:z.string().optional(),institutionId:z.string().uuid(),pin:z.string().regex(/^[1-9]\d{5}$/)}).strict().safeParse(req.body);
  if(!parsed.success)return sendZodValidationError(res,parsed.error,'body');
  try{
    const {institutionId,pin,token}=parsed.data;
    const auth=await resolveTenantAccessFromToken({token:resolveToken(req)||token||'',targetInstitutionId:institutionId});
    if(!auth.ok||!campusAccess(auth.access,true))return res.status(403).json({ok:false,error:'Campus management required.'});
    const {pins}=await import('../repositories/pin-index.js');
    return res.json({ok:true,places:(pins[pin]||[]).map(([city,district,state])=>({city,district,state}))});
  }catch(e){next(e);}
});

institutionRouter.post('/campuses/upsert', async (req, res) => {
  const parsed = campusUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertCampus(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const campusCourseStructureQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid(),
  academicYearId: z.string().uuid()
});

institutionRouter.get('/campuses/course-structure', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = campusCourseStructureQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getCampusCourseStructure({ token, ...parsed.data });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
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
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await setCampusActive(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});
