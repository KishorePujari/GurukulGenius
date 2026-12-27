import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { requireModuleAccess } from './_authz.js';
import {
  attendanceServiceHealth,
  offlineRoster,
  getEffectiveAttendancePolicy,
  getAttendanceCapabilityStatus,
  getAttendanceCompliance,
  listAttendanceCorrectionRequests,
  getWardAttendanceSummary,
  listWardOptions,
  listAttendanceEntries,
  listAttendanceLookups,
  listAttendancePolicies,
  listAttendanceReports,
  listSectionAttendance,
  listStudentLeaveRequests,
  requestStudentLeave,
  requestAttendanceCorrection,
  reviewStudentLeaveRequest,
  reviewAttendanceCorrection,
  upsertAttendancePolicy,
  upsertAttendanceSession
} from '../services/attendance-service.js';

export const attendanceRouter = Router();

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

attendanceRouter.get('/', async (req, res) => {
  const gate = await requireModuleAccess(req, res, {
    moduleName: 'attendance',
    viewAnyOf: ['attendance.view', 'attendance.manage'],
    manageAnyOf: ['attendance.manage']
  });
  if (!gate) return;

  const health = await attendanceServiceHealth();
  res.json({
    ...health,
    module: 'attendance',
    message: 'attendance module online',
    canManage: gate.canManage
  });
});

const lookupsQuerySchema = z.object({
  currentLesson: z.literal('1').optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional()
});

const capabilityStatusQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  featureCode: z.string().min(1)
});

attendanceRouter.get('/capability-status', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = capabilityStatusQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getAttendanceCapabilityStatus({
    token,
    institutionId: parsed.data.institutionId,
    featureCode: parsed.data.featureCode
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

attendanceRouter.get('/lookups', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = lookupsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listAttendanceLookups({
    token,
    currentLesson: parsed.data.currentLesson === '1',
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    academicYearId: parsed.data.academicYearId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const policyListQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  search: z.string().max(200).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

attendanceRouter.get('/policies', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = policyListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listAttendancePolicies({
    token,
    institutionId: parsed.data.institutionId,
    search: parsed.data.search,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true',
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const effectivePolicyQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusCourseSectionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

attendanceRouter.get('/policies/effective', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = effectivePolicyQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getEffectiveAttendancePolicy({
    token,
    institutionId: parsed.data.institutionId,
    campusCourseSectionId: parsed.data.campusCourseSectionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    attendanceDate: parsed.data.attendanceDate
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const policyUpsertSchema = z.object({
  policyCampusId:z.string().uuid().optional(),
  token: z.string().min(10),
  policyId: z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  policyCode: z.string().min(2).max(40).optional(),
  policyName: z.string().max(140).optional(),
  attendanceMode: z.enum(['DAILY', 'PERIODIC', 'EVENT_BASED', 'MIXED', 'ONCE_DAILY', 'TWICE_DAILY', 'EVERY_PERIOD']).optional(),
  attendanceSources: z.array(z.enum(['MANUAL', 'RFID', 'BIOMETRIC', 'QR', 'MIXED'])).max(10).optional(),
  allowedStatuses: z.array(z.enum(['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY'])).min(1).max(10).optional(),
  teacherEditWindowHours: z.coerce.number().int().min(0).max(168).optional(),
  adminEditAfterLock: z.boolean().optional(),
  requireReasonForEdit: z.boolean().optional(),
  mobileViewMode: z.enum(['TABLE', 'GALLERY', 'FOCUS_CAROUSEL']).optional(),
  requiredPeriodsPerDay: z.coerce.number().int().min(1).max(20).optional(),
  allowLeaveMarking: z.boolean().optional(),
  afternoonStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  cutoffTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  autoAbsentAfterCutoff: z.boolean().optional(),
  notifyTeacherReminder: z.boolean().optional(),
  reminderMinutesBefore: z.coerce.number().int().min(0).max(240).optional(),
  notifyParentOnAbsent: z.boolean().optional(),
  notifyParentOnLate: z.boolean().optional(),
  lateAfter: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  sortOrder: z.coerce.number().int().min(1).max(9999).optional(),
  isActive: z.boolean().optional()
});

attendanceRouter.post('/policies/upsert', async (req, res) => {
  const parsed = policyUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  try {
    const out = await upsertAttendancePolicy(parsed.data);
    if (!out.ok) return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
  } catch(error) {
    if((error as {code?:string}).code==='23505')
      return res.status(409).json({ok:false,error:'Choose a different policy code. This one is already in use at this institution.'});
    console.error('attendance_policy_save_failed');
    return res.status(503).json({ok:false,error:'Could not confirm the policy change. Refresh before retrying.'});
  }
});

const rosterRequest=z.object({
  directory:z.literal(true).optional(),
  institutionId:z.string().uuid(),profileId:z.string().uuid(),campusId:z.string().uuid().nullable(),
  versions:z.array(z.object({id:z.string().uuid(),revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(100)
}).strict();
attendanceRouter.route('/offline-roster').get(roster).post(roster);
async function roster(req:import('express').Request,res:import('express').Response){
  res.set('Cache-Control','private, no-store');
  const token=resolveToken(req);
  if(!token)return res.status(401).json({ok:false,error:'Token required'});
  try{
    const input=req.method==='POST'?rosterRequest.safeParse(req.body):null;
    if(input && !input.success)return res.status(400).json({ok:false,error:'Invalid class list request.'});
    const result=await offlineRoster(token,input?.data);
    return res.status(result.ok?200:403).json(result);
  }catch{
    return res.status(503).json({ok:false,error:'Class lists are temporarily unavailable.'});
  }
}

const sessionUpsertSchema = z.object({
  expectedVersion:z.string().regex(/^[0-9]{1,20}$/).optional(),
  requestId:z.string().uuid().optional(),
  profileId:z.string().uuid().optional(),
  campusId:z.string().uuid().optional(),
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  campusCourseSectionId: z.string().uuid(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodNo: z.coerce.number().int().min(1).max(20).optional(),
  notes: z.string().max(500).optional(),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(['PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'HALF_DAY']),
        remarks: z.string().max(500).optional(),
        inTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
        outTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional()
      })
    )
    .default([])
});

const offlineBatch=z.object({
  token:z.string().min(10),profileId:z.string().uuid(),institutionId:z.string().uuid(),
  requestId:z.string().uuid(),expectedVersion:z.literal('0'),
  registers:z.array(sessionUpsertSchema.omit({token:true,profileId:true,institutionId:true,notes:true})
    .extend({campusId:z.string().uuid(),requestId:z.string().uuid(),expectedVersion:z.literal('0'),
      periodNo:z.number().int().min(1).max(20)})).min(1).max(20)
});

attendanceRouter.post('/sessions/upsert', async (req, res) => {
  if(req.body?.registers!==undefined){
    const batch=offlineBatch.safeParse(req.body);
    if(!batch.success)return sendZodValidationError(res,batch.error,'body');
    const {token,profileId,institutionId,registers}=batch.data;
    try{
      // Each register is independently idempotent. A retry never rewrites a confirmed register.
      const conflicts:string[]=[];
      for(const register of registers){
        const result=await upsertAttendanceSession({...register,token,profileId,institutionId,offlineClass:true});
        if(!result.ok){
          if(!result.error.startsWith('Conflict:'))return res.status(statusFromError(result.error)).json(result);
          conflicts.push(register.requestId);
        }
      }
      if(conflicts.length)return res.status(409).json({ok:false,conflict:true,conflicts,error:'Conflict: review changed registers before resubmitting.'});
      return res.json({ok:true});
    }catch{
      return res.status(503).json({ok:false,error:'Could not confirm the registers. Retry after reconnecting.'});
    }
  }
  const parsed = sessionUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  try {
    const out = await upsertAttendanceSession(parsed.data);
    if (!out.ok) return res.status(out.error.startsWith('Conflict:')?409:statusFromError(out.error)).json(out);
    return res.json(out);
  } catch {
    console.error('attendance_save_failed');
    return res.status(503).json({ok:false,error:'Could not confirm save. Retry after reconnecting.'});
  }
});

const sectionSessionsQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusCourseSectionId: z.string().uuid(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

attendanceRouter.get('/sessions', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = sectionSessionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listSectionAttendance({
    token,
    institutionId: parsed.data.institutionId,
    campusCourseSectionId: parsed.data.campusCourseSectionId,
    fromDate: parsed.data.fromDate,
    toDate: parsed.data.toDate,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const sessionEntriesQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  sessionId: z.string().uuid()
});

attendanceRouter.get('/sessions/entries', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = sessionEntriesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listAttendanceEntries({
    token,
    institutionId: parsed.data.institutionId,
    sessionId: parsed.data.sessionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const complianceQuerySchema = z.object({
  refresh:z.literal('1').optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional()
});

attendanceRouter.get('/compliance', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = complianceQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getAttendanceCompliance({
    refresh:parsed.data.refresh==='1',
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    month: parsed.data.month
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const reportQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reportType: z
    .enum(['DAILY_REGISTER', 'MONTHLY_REGISTER', 'STUDENT_SUMMARY', 'CLASS_SUMMARY', 'TEACHER_COMPLIANCE', 'LEAVE_REPORT'])
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

attendanceRouter.get('/reports', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = reportQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listAttendanceReports({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    courseId: parsed.data.courseId,
    sectionId: parsed.data.sectionId,
    academicYearId: parsed.data.academicYearId,
    fromDate: parsed.data.fromDate,
    toDate: parsed.data.toDate,
    reportType: parsed.data.reportType,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const correctionListQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

attendanceRouter.get('/corrections', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');
  const parsed = correctionListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listAttendanceCorrectionRequests({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    sectionId: parsed.data.sectionId,
    status: parsed.data.status,
    fromDate: parsed.data.fromDate,
    toDate: parsed.data.toDate,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const correctionRequestSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  sectionId: z.string().uuid(),
  studentId: z.string().uuid(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodNo: z.coerce.number().int().min(1).max(20).optional(),
  requestedStatus: z.enum(['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']),
  reason: z.string().min(5).max(1000)
});

attendanceRouter.post('/corrections/request', async (req, res) => {
  const parsed = correctionRequestSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await requestAttendanceCorrection(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const correctionReviewSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  correctionRequestId: z.string().uuid(),
  decision: z.enum(['APPROVE', 'REJECT', 'CANCEL']),
  note: z.string().max(1000).optional()
});

attendanceRouter.post('/corrections/review', async (req, res) => {
  const parsed = correctionReviewSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await reviewAttendanceCorrection(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const leaveListQuerySchema = z.object({
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(5).max(100).optional()
});

attendanceRouter.get('/leaves', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = leaveListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listStudentLeaveRequests({
    token,
    institutionId: parsed.data.institutionId,
    campusId: parsed.data.campusId,
    studentId: parsed.data.studentId,
    status: parsed.data.status,
    fromDate: parsed.data.fromDate,
    toDate: parsed.data.toDate,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const leaveRequestSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid(),
  fromDate: z.string().date(),
  toDate: z.string().date(),
  reason: z.string().max(800).optional(),
  attachmentDataUrl: z.string().max(12_000_000).optional(),
  attachmentFileName: z.string().max(180).optional(),
  attachmentMimeType: z.string().max(120).optional(),
  attachmentUrl: z.string().max(400).optional()
});

attendanceRouter.post('/leaves/request', async (req, res) => {
  const parsed = leaveRequestSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await requestStudentLeave(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const leaveReviewSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  leaveRequestId: z.string().uuid(),
  decision: z.enum(['APPROVE', 'REJECT', 'CANCEL']),
  note: z.string().max(500).optional()
});

attendanceRouter.post('/leaves/review', async (req, res) => {
  const parsed = leaveReviewSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await reviewStudentLeaveRequest(parsed.data);
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const wardSummaryQuerySchema = z.object({
  series:z.string().max(95).regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])(,[1-9]\d{3}-(0[1-9]|1[0-2])){0,11}$/).optional(),
  institutionId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  month: z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/).optional()
});

attendanceRouter.get('/ward-summary', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = wardSummaryQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getWardAttendanceSummary({
    series:parsed.data.series?.split(','),
    token,
    institutionId: parsed.data.institutionId,
    studentId: parsed.data.studentId,
    month: parsed.data.month
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});

const wardsQuerySchema = z.object({
  institutionId: z.string().uuid().optional()
});

attendanceRouter.get('/wards', async (req, res) => {
  const token = resolveToken(req as unknown as { headers: Record<string, unknown>; query: Record<string, unknown> });
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const parsed = wardsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listWardOptions({
    token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromError(out.error)).json(out);
  return res.json(out);
});
