import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { requireModuleAccess } from './_authz.js';
import {assertTenantPermission} from '../services/tenant-access-service.js';
import {canRequire,designRequest,designerAccess,designError} from '../services/registration-design.js';
import {catalogue} from '../repositories/registration-catalogue.js';
import {activeSchool,designInstitutions,designFor,writeDesign} from '../repositories/registration-design.js';
import {transaction} from '../repositories/onboarding.js';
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
    revision:z.string().max(64).optional(),
    parents:z.array(z.object({parentType:z.enum(['FATHER','MOTHER']),
      mobileNumber:z.string().trim().regex(/^(?:[0-9]{10,15})?$/).nullish()}).passthrough()).max(2)
      .refine(rows=>new Set(rows.map(p=>p.parentType)).size===rows.length).optional(),
    campusId:z.string().uuid().optional(),
    academic:z.object({
      campusId:z.string().uuid().or(z.literal('')).optional(),
      boardId:z.string().uuid().or(z.literal('')).nullish(),
      academicYearId:z.string().uuid().or(z.literal('')).nullish(),
      rollNumber:z.string().trim().max(40).nullish(),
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

studentsRouter.route('/field-policy/designer').get(designHandler).post(designHandler);
async function designHandler(req:import('express').Request,res:import('express').Response){
  res.set('Cache-Control','no-store');
  try{
    const token=resolveToken(req as unknown as {headers:Record<string,unknown>;query:Record<string,unknown>});
    if(!token)return res.status(401).json({ok:false,error:'Sign in to continue.'});
    const reading=req.method==='GET'||req.method==='HEAD';
    const scope=lookupsQuerySchema.safeParse(reading?req.query:req.body);
    if(!scope.success)return sendBadRequest(res,'Invalid institution.');
    const targetInstitutionId=scope.data.institutionId;
    const auth=await assertTenantPermission({token,targetInstitutionId,anyOf:['students.manage']});
    if(!auth.ok)return res.status(statusFromError(auth.error)).json(auth);
    const actor=auth.access;
    if(!designerAccess(actor))return res.status(403).json({ok:false,error:'Registration settings access required.'});
    if(reading&&actor.isCompanyRole&&!targetInstitutionId)
      return res.json({ok:true,institutions:await designInstitutions()});
    const school=targetInstitutionId||actor.tenantId;
    if(!await activeSchool(school))return res.status(403).json({ok:false,error:'Institution unavailable.'});
    if(reading){
      const [design,registry,options]=await Promise.all([designFor(school),catalogue(),listStudentLookups({token,institutionId:school})]);
      if(!options.ok)return res.status(statusFromError(options.error)).json(options);
      return res.json({ok:true,...design,institutionId:school,
        fields:registry.fields.map(f=>({...f,canRequire:canRequire(f)})),
        campuses:options.campuses,boards:options.boards});
    }
    const parsed=designRequest.safeParse(req.body);
    if(!parsed.success)return sendZodValidationError(res,parsed.error,'body');
    const {action,fields,institutionId,revision,campusId,boardId}=parsed.data;
    const error=designError(fields,(await catalogue()).fields);
    if(error)return res.status(400).json({ok:false,error});
    if(action==='preview'){
      const result=await getStudentFieldPolicyEffective({token,institutionId,campusId,boardId},fields);
      return res.status(result.ok?200:statusFromError(result.error)).json(result);
    }
    const saved=await transaction(c=>writeDesign(c,actor,revision,fields,action==='publish',institutionId));
    if(!saved)return res.status(409).json({ok:false,error:'A newer version exists. Reload before editing again.'});
    return res.json({ok:true,revision:revision+1});
  }catch{
    return res.status(503).json({ok:false,error:'The registration designer is unavailable. Please retry.'});
  }
}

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
