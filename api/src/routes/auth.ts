import { Router } from 'express';
import {navigationInput,updateNavigation} from '../services/navigation.js';
import {pins} from '../repositories/navigation.js';
import {runtime} from '../services/compatibility.js';
import {client as mobileClient,checkRelease} from '../services/mobile-releases.js';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { statusFromAccessError } from './_status.js';
import {
  changePassword,
  confirmPasswordReset,
  getAuthContext,
  getLoginOptions,
  listActiveRoles,
  listUserManagementCampuses,
  listUserManagementInstitutions,
  listUserManagementRoles,
  listUsersForManagement,
  loginWithPassword,
  logoutSession,
  refreshSession,
  listDemoRoles,
  requestPasswordReset,
  requestPasswordResetWithRecovery,
  requestPasswordResetAdminApproval,
  startDemoSession,
  listPasswordResetApprovalRequests,
  reviewPasswordResetApprovalRequest,
  requestLoginOtp,
  selectActiveProfile,
  upsertUserForManagement,
  verifyLoginOtp
} from '../services/auth-service.js';
import { getEffectiveAccessSnapshot,shellBootstrap } from '../services/tenant-access-service.js';
import { createSimpleRateLimiter } from '../middleware/rate-limit.js';

export const authRouter = Router();
authRouter.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});

const loginRateLimit = createSimpleRateLimiter({
  bucketKey: 'auth:login',
  windowMs: 60_000,
  maxHits: 10,
  message: 'Too many login attempts. Please try again in a minute.'
});
const otpRequestRateLimit = createSimpleRateLimiter({
  bucketKey: 'auth:otp:request',
  windowMs: 60_000,
  maxHits: 5,
  message: 'Too many OTP requests. Please try again in a minute.'
});
const otpVerifyRateLimit = createSimpleRateLimiter({
  bucketKey: 'auth:otp:verify',
  windowMs: 60_000,
  maxHits: 12,
  message: 'Too many OTP verification attempts. Please try again shortly.'
});
const passwordResetRateLimit = createSimpleRateLimiter({
  bucketKey: 'auth:password:reset',
  windowMs: 60_000,
  maxHits: 5,
  message: 'Too many password reset attempts. Please try again shortly.'
});

authRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'auth', message: 'ready' });
});

const installation = z.object({id:z.string().uuid(),platform:z.enum(['Android','iOS']),
  resumeProfile:z.string().uuid().optional()}).strict().optional();
const loginSchema = z.object({
  installation,
  mobile: z.string().min(10).max(15),
  password: z.string().min(1).max(120)
});

authRouter.post('/login', loginRateLimit, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await loginWithPassword(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.get('/demo/roles', async (_req, res) => {
  const out = await listDemoRoles();
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

const demoStartSchema = z.object({
  roleCode: z.string().min(2).max(64)
});

authRouter.post('/demo/start', loginRateLimit, async (req, res) => {
  const parsed = demoStartSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await startDemoSession(parsed.data);
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

const otpSchema = z.object({
  installation,
  mobile: z.string().min(10).max(15),
  otp: z.string().min(4).max(8)
});

const otpRequestSchema = z.object({
  mobile: z.string().min(10).max(15)
});

const loginOptionsQuerySchema = z.object({
  mobile: z.string().min(10).max(15)
});

authRouter.get('/login/options', async (req, res) => {
  const parsed = loginOptionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await getLoginOptions(parsed.data);
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

authRouter.post('/otp/request', otpRequestRateLimit, async (req, res) => {
  const parsed = otpRequestSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await requestLoginOtp(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.post('/otp/verify', otpVerifyRateLimit, async (req, res) => {
  const parsed = otpSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await verifyLoginOtp(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const selectSchema = z.object({
  token: z.string().min(10),
  profileId: z.string().uuid()
});

authRouter.post('/profile/select', async (req, res) => {
  const parsed = selectSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await selectActiveProfile(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.post('/me/navigation',async(req,res)=>{
  const token=req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return res.sendStatus(401);
  const parsed=navigationInput.safeParse(req.body);
  if(!parsed.success)return sendZodValidationError(res,parsed.error,'body');
  try {
    if(!await updateNavigation(token,parsed.data))return res.sendStatus(403);
    return res.json({ok:true});
  } catch {
    return res.status(503).json({ok:false,error:'Unable to save shortcuts.'});
  }
});

authRouter.get('/me/bootstrap',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const token=req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return res.status(401).json({ok:false,error:'Sign in required'});
  try {
    const out=await shellBootstrap(token);
    if(out.ok && out.activeProfile && !out.requiresPasswordChange){
      const {tenantId,profileId}=out.activeProfile;
      let update;
      const header=req.get('X-GG-App');
      if(header){
        const [platform,appId,build,...extra]=header.split(':');
        const device=mobileClient.safeParse({platform,appId,build:Number(build)});
        if(extra.length||!device.success)return res.status(400).json({ok:false,error:'Invalid mobile build.'});
        update=await checkRelease(device.data,tenantId,profileId);
        if(update?.required)return res.status(426).json({ok:false,code:'UPDATE_REQUIRED',update});
      }
      const [compatibility,shortcuts]=await Promise.all([
        runtime(tenantId,profileId).catch(()=>null),
        pins({...out.activeProfile,accountId:out.accountId}).catch(()=>null)
      ]);
      return res.json({...out,update,compatibility,navigation:shortcuts && {pins:shortcuts}});
    }
    return res.status(out.ok?200:401).json(out);
  } catch {
    return res.status(503).json({ok:false,error:'Unable to verify session. Please retry.'});
  }
});

authRouter.get('/me/context', async (req, res) => {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || String(req.query.token || '').trim();
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const out = await getAuthContext({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.get('/roles', async (req, res) => {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || String(req.query.token || '').trim();
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const out = await listActiveRoles({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.get('/me/effective-access', async (req, res) => {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || String(req.query.token || '').trim();
  if (!token) return sendBadRequest(res, 'Token is required', 'token');

  const out = await getEffectiveAccessSnapshot({ token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const changePasswordSchema = z.object({
  token: z.string().min(10),
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(120)
});

authRouter.post('/password/change', async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await changePassword(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10)
});

authRouter.post('/refresh', async (req, res) => {
  res.set('Cache-Control','no-store');
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  try {
    const out = await refreshSession(parsed.data);
    if (!out.ok) return res.status(401).json(out);
    return res.json(out);
  } catch {
    return res.status(503).json({ok:false,error:'Session renewal temporarily unavailable'});
  }
});

const logoutSchema = z.object({
  token: z.string().min(10)
});

authRouter.post('/logout', async (req, res) => {
  const parsed = logoutSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await logoutSession(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const passwordResetRequestSchema = z.object({
  mobile: z.string().min(10).max(15)
});

authRouter.post('/password/reset/request', passwordResetRateLimit, async (req, res) => {
  const parsed = passwordResetRequestSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await requestPasswordReset(parsed.data);
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

const passwordResetRecoverySchema = z.object({
  mobile: z.string().min(10).max(15),
  institutionCode: z.string().min(2).max(64).optional(),
  identityType: z.enum(['STUDENT_ADMISSION', 'STAFF_EMPLOYEE']),
  identityValue: z.string().min(1).max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});

authRouter.post('/password/reset/recovery', passwordResetRateLimit, async (req, res) => {
  const parsed = passwordResetRecoverySchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await requestPasswordResetWithRecovery(parsed.data);
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

const passwordResetApprovalRequestSchema = z.object({
  mobile: z.string().min(10).max(15),
  institutionCode: z.string().min(2).max(64).optional(),
  identityType: z.enum(['STUDENT_ADMISSION', 'STAFF_EMPLOYEE']).optional(),
  identityValue: z.string().min(1).max(80).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().max(240).optional()
});

authRouter.post('/password/reset/approval/request', passwordResetRateLimit, async (req, res) => {
  const parsed = passwordResetApprovalRequestSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await requestPasswordResetAdminApproval(parsed.data);
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

const passwordResetApprovalsQuerySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional()
});

authRouter.get('/password/reset/approvals', async (req, res) => {
  const parsed = passwordResetApprovalsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await listPasswordResetApprovalRequests(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const passwordResetApprovalReviewSchema = z.object({
  token: z.string().min(10),
  requestId: z.string().uuid(),
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewNotes: z.string().max(240).optional()
});

authRouter.post('/password/reset/approval/review', async (req, res) => {
  const parsed = passwordResetApprovalReviewSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await reviewPasswordResetApprovalRequest(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});

const passwordResetConfirmSchema = z.object({
  mobile: z.string().min(10).max(15),
  resetToken: z.string().min(10),
  newPassword: z.string().min(6).max(120)
});

authRouter.post('/password/reset/confirm', passwordResetRateLimit, async (req, res) => {
  const parsed = passwordResetConfirmSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');
  const out = await confirmPasswordReset(parsed.data);
  if (!out.ok) return res.status(400).json(out);
  return res.json(out);
});

const userInstitutionsQuerySchema = z.object({
  token: z.string().min(10)
});

authRouter.get('/users/institutions', async (req, res) => {
  const parsed = userInstitutionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listUserManagementInstitutions({
    token: parsed.data.token
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

authRouter.get('/users/tenants', async (req, res) => {
  const parsed = userInstitutionsQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');
  const out = await listUserManagementInstitutions({ token: parsed.data.token });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json({
    ok: true,
    institutions: out.institutions,
    tenants: out.institutions.map((row) => ({
      tenantId: row.institutionId,
      code: row.code,
      name: row.name
    }))
  });
});

const userRolesQuerySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional()
});

authRouter.get('/users/roles', async (req, res) => {
  const parsed = userRolesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listUserManagementRoles({
    token: parsed.data.token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const userCampusesQuerySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional()
});

authRouter.get('/users/campuses', async (req, res) => {
  const parsed = userCampusesQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listUserManagementCampuses({
    token: parsed.data.token,
    institutionId: parsed.data.institutionId
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const userListQuerySchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().optional(),
  roleCode: z.string().min(2).optional(),
  campusId: z.string().uuid().optional(),
  isActive: z.enum(['true', 'false']).optional()
});

authRouter.get('/users', async (req, res) => {
  const parsed = userListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'query');

  const out = await listUsersForManagement({
    token: parsed.data.token,
    institutionId: parsed.data.institutionId,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
    search: parsed.data.search,
    roleCode: parsed.data.roleCode,
    campusId: parsed.data.campusId,
    isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true'
  });
  if (!out.ok) return res.status(statusFromAccessError(out.error, 401)).json(out);
  return res.json(out);
});

const userUpsertSchema = z.object({
  token: z.string().min(10),
  institutionId: z.string().uuid().optional(),
  accountId: z.string().uuid().optional(),
  mobile: z.string().regex(/^\d{10,15}$/),
  displayName: z.string().max(120).optional(),
  isActive: z.boolean().optional(),
  defaultPassword: z.string().trim().min(12).max(120).optional(),
  roleCodes: z.array(z.string().min(2)).min(1),
  campusIds: z.array(z.string().uuid()).optional(),
  primaryCampusId: z.string().uuid().optional()
});

authRouter.post('/users/upsert', async (req, res) => {
  const parsed = userUpsertSchema.safeParse(req.body);
  if (!parsed.success) return sendZodValidationError(res, parsed.error, 'body');

  const out = await upsertUserForManagement(parsed.data);
  if (!out.ok) return res.status(statusFromAccessError(out.error, 400)).json(out);
  return res.json(out);
});
