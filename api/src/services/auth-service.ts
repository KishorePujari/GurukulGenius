import crypto from 'crypto';
import { db } from '../db.js';
import { env } from '../config.js';

type SessionResult = {
  sessionId: string;
  token: string;
  refreshToken: string;
};

type ProfileView = {
  profileId: string;
  roleCode: string;
  roleName?: string;
  roleCodes: string[];
  tenantId: string;
  tenantName?: string;
  campusId: string | null;
  campusName?: string | null;
  name: string;
};

type SessionView = {
  sessionId: string;
  accountId: string;
  activeProfileId: string | null;
};

type UserMgmtAccess = {
  accountId: string;
  profileId: string;
  institutionId: string;
  roleCodes: string[];
  permissions: string[];
  isCompanyRole: boolean;
  canView: boolean;
  canManage: boolean;
};

const COMPANY_ROLE_CODES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
const INSTITUTION_USER_ADMIN_ROLE_CODES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN', 'PRINCIPAL']);

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseDurationToIntervalLiteral(value: string, fallbackMinutes: number): { count: number; unit: 'minutes' | 'hours' | 'days' } {
  const text = String(value || '').trim().toLowerCase();
  const match = text.match(/^(\d+)\s*([mhd])$/);
  if (!match) return { count: fallbackMinutes, unit: 'minutes' };
  const count = Math.max(1, Number(match[1] || 0));
  const code = String(match[2] || 'm');
  if (code === 'h') return { count, unit: 'hours' };
  if (code === 'd') return { count, unit: 'days' };
  return { count, unit: 'minutes' };
}

async function fetchProfiles(accountId: string): Promise<ProfileView[]> {
  const result = await db.query(
    `SELECT
       p.id AS profile_id,
       p.display_name,
       p.institution_id,
       i.name AS institution_name,
       p.campus_id,
       c.name AS campus_name,
       COALESCE(
         MAX(CASE WHEN pr.is_primary THEN r.role_code END),
         MIN(r.role_code),
         'USER'
       ) AS primary_role_code,
       COALESCE(
         MAX(CASE WHEN pr.is_primary THEN r.role_name END),
         MIN(r.role_name),
         'User'
       ) AS primary_role_name,
       COALESCE(
         array_remove(
           array_agg(DISTINCT r.role_code ORDER BY r.role_code),
           NULL
         ),
         ARRAY[]::TEXT[]
       ) AS role_codes
     FROM auth_profiles p
     JOIN institutions i ON i.id = p.institution_id
     LEFT JOIN campuses c ON c.id = p.campus_id
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     LEFT JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE p.account_id = $1
       AND p.is_active = TRUE
     GROUP BY p.id, p.display_name, p.institution_id, i.name, p.campus_id, c.name
     ORDER BY MAX(CASE WHEN pr.is_primary THEN 1 ELSE 0 END) DESC, p.created_at ASC`,
    [accountId]
  );

  return result.rows.map((row: any) => {
    const roleCodes = Array.isArray(row.role_codes) ? row.role_codes : [];
    return {
      profileId: String(row.profile_id),
      roleCode: String(row.primary_role_code || roleCodes[0] || 'USER'),
      roleName: String(row.primary_role_name || ''),
      roleCodes,
      tenantId: String(row.institution_id),
      tenantName: String(row.institution_name || ''),
      campusId: row.campus_id ? String(row.campus_id) : null,
      campusName: row.campus_name ? String(row.campus_name) : null,
      name: String(row.display_name || '')
    };
  });
}

async function resolveSession(token: string): Promise<SessionView | null> {
  const result = await db.query(
    `SELECT id, account_id, active_profile_id
     FROM auth_sessions
     WHERE access_token_hash = $1
       AND revoked_at IS NULL
       AND expires_at > NOW()
     ORDER BY created_at DESC
     LIMIT 1`,
    [hashToken(token)]
  );
  if (!result.rowCount) return null;
  return {
    sessionId: String(result.rows[0].id),
    accountId: String(result.rows[0].account_id),
    activeProfileId: result.rows[0].active_profile_id ? String(result.rows[0].active_profile_id) : null
  };
}

async function resolveSessionByRefreshToken(refreshToken: string): Promise<SessionView | null> {
  const result = await db.query(
    `SELECT id, account_id, active_profile_id
     FROM auth_sessions
     WHERE refresh_token_hash = $1
       AND revoked_at IS NULL
       AND COALESCE(refresh_expires_at, expires_at) > NOW()
     ORDER BY created_at DESC
     LIMIT 1`,
    [hashToken(refreshToken)]
  );
  if (!result.rowCount) return null;
  return {
    sessionId: String(result.rows[0].id),
    accountId: String(result.rows[0].account_id),
    activeProfileId: result.rows[0].active_profile_id ? String(result.rows[0].active_profile_id) : null
  };
}

async function writeAudit(input: {
  institutionId: string | null;
  accountId: string;
  profileId: string | null;
  eventCode: string;
  eventStatus?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  moduleCode?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs
      (tenant_institution_id, actor_account_id, actor_profile_id, event_code, event_status, module_code, payload_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())`,
    [
      input.institutionId,
      input.accountId,
      input.profileId,
      input.eventCode,
      input.eventStatus || 'SUCCESS',
      input.moduleCode || 'AUTH',
      JSON.stringify(input.payload || {})
    ]
  );
}

async function createSession(accountId: string, activeProfileId: string): Promise<SessionResult> {
  const token = crypto.randomBytes(24).toString('hex');
  const refreshToken = crypto.randomBytes(24).toString('hex');
  const accessHash = hashToken(token);
  const refreshHash = hashToken(refreshToken);

  const accessTtl = parseDurationToIntervalLiteral(env.ACCESS_TOKEN_TTL, 15);
  const refreshDays = Math.max(1, Number(env.REFRESH_TOKEN_TTL_DAYS || 30));
  const inserted = await db.query(
    `INSERT INTO auth_sessions
      (account_id, active_profile_id, access_token_hash, refresh_token_hash, expires_at, refresh_expires_at, created_at)
     VALUES ($1, $2, $3, $4, NOW() + ($5::INT * (CASE WHEN $6 = 'minutes' THEN INTERVAL '1 minute' WHEN $6 = 'hours' THEN INTERVAL '1 hour' ELSE INTERVAL '1 day' END)), NOW() + ($7::INT * INTERVAL '1 day'), NOW())
     RETURNING id::text AS session_id`,
    [accountId, activeProfileId, accessHash, refreshHash, accessTtl.count, accessTtl.unit, refreshDays]
  );

  return {
    sessionId: String(inserted.rows[0]?.session_id || ''),
    token,
    refreshToken
  };
}

async function issuePasswordResetToken(accountId: string): Promise<string> {
  const resetToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashToken(resetToken);
  await db.query(
    `INSERT INTO auth_password_reset_tokens
      (account_id, token_hash, expires_at, created_at)
     VALUES ($1::uuid, $2, NOW() + ($3::INT * INTERVAL '1 minute'), NOW())`,
    [accountId, tokenHash, env.OTP_TTL_MINUTES]
  );
  return resetToken;
}

export async function loginWithPassword(input: {
  mobile: string;
  password: string;
}): Promise<
  | { ok: true; otpRequired: true; hint: string }
  | { ok: true; otpRequired: false; token: string; refreshToken: string; profiles: ProfileView[]; activeProfile: ProfileView }
  | { ok: false; error: string }
> {
  const mobile = String(input.mobile || '').trim();
  const password = String(input.password || '');
  if (!mobile || !password) return { ok: false, error: 'Mobile and password are required' };

  const accountResult = await db.query(
    `SELECT
       id,
       is_active,
       is_locked,
       failed_attempts,
       COALESCE((password_hash = crypt($2, password_hash)), FALSE) AS pass_ok
     FROM auth_accounts
     WHERE mobile = $1`,
    [mobile, password]
  );
  if (!accountResult.rowCount) return { ok: false, error: 'Invalid credentials' };

  const account = accountResult.rows[0];
  const accountId = String(account.id);

  if (!account.is_active) return { ok: false, error: 'Account inactive' };
  if (account.is_locked) return { ok: false, error: 'Account locked' };

  if (!account.pass_ok) {
    await db.query(
      `UPDATE auth_accounts
       SET failed_attempts = failed_attempts + 1,
           is_locked = CASE WHEN failed_attempts + 1 >= 5 THEN TRUE ELSE is_locked END,
           updated_at = NOW()
       WHERE id = $1`,
      [accountId]
    );
    return { ok: false, error: 'Invalid credentials' };
  }

  await db.query(
    `UPDATE auth_accounts
     SET failed_attempts = 0,
         last_login_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [accountId]
  );

  const profiles = await fetchProfiles(accountId);
  if (!profiles.length) return { ok: false, error: 'No active profile mapped' };

  const activeProfile = profiles[0];
  const session = await createSession(accountId, activeProfile.profileId);
  return { ok: true, otpRequired: false, ...session, profiles, activeProfile };
}

export async function requestLoginOtp(input: {
  mobile: string;
}): Promise<{ ok: true; hint: string } | { ok: false; error: string }> {
  const mobile = String(input.mobile || '').trim();
  if (!mobile) return { ok: false, error: 'Mobile is required' };

  const accountResult = await db.query(
    `SELECT id, is_active, is_locked
     FROM auth_accounts
     WHERE mobile = $1`,
    [mobile]
  );
  if (!accountResult.rowCount) return { ok: false, error: 'Account not found' };

  const account = accountResult.rows[0];
  const accountId = String(account.id);
  if (!account.is_active) return { ok: false, error: 'Account inactive' };
  if (account.is_locked) return { ok: false, error: 'Account locked' };

  await db.query(
    `INSERT INTO auth_otps (account_id, purpose, otp_hash, expires_at, created_at)
     VALUES ($1, 'LOGIN', crypt($2, gen_salt('bf')), NOW() + ($3::INT * INTERVAL '1 minute'), NOW())`,
    [accountId, '123456', env.OTP_TTL_MINUTES]
  );

  return { ok: true, hint: 'OTP sent. Use 123456 for demo.' };
}

export async function verifyLoginOtp(input: {
  mobile: string;
  otp: string;
}): Promise<
  | { ok: true; token: string; refreshToken: string; profiles: ProfileView[]; activeProfile: ProfileView }
  | { ok: false; error: string }
> {
  const mobile = String(input.mobile || '').trim();
  const otp = String(input.otp || '').trim();
  if (!mobile || !otp) return { ok: false, error: 'Mobile and OTP are required' };

  const accountResult = await db.query(
    `SELECT id, is_active, is_locked
     FROM auth_accounts
     WHERE mobile = $1`,
    [mobile]
  );
  if (!accountResult.rowCount) return { ok: false, error: 'Invalid OTP' };
  const account = accountResult.rows[0];
  const accountId = String(account.id);
  if (!account.is_active || account.is_locked) return { ok: false, error: 'Account not eligible for login' };

  const otpResult = await db.query(
    `SELECT id
     FROM auth_otps
     WHERE account_id = $1
       AND purpose = 'LOGIN'
       AND consumed_at IS NULL
       AND expires_at > NOW()
       AND otp_hash = crypt($2, otp_hash)
     ORDER BY created_at DESC
     LIMIT 1`,
    [accountId, otp]
  );
  if (!otpResult.rowCount) return { ok: false, error: 'Invalid OTP' };

  const otpId = String(otpResult.rows[0].id);
  await db.query(`UPDATE auth_otps SET consumed_at = NOW() WHERE id = $1`, [otpId]);

  const profiles = await fetchProfiles(accountId);
  if (!profiles.length) return { ok: false, error: 'No active profile mapped' };
  const activeProfile = profiles[0];
  const session = await createSession(accountId, activeProfile.profileId);

  return { ok: true, ...session, profiles, activeProfile };
}

export async function refreshSession(input: {
  refreshToken: string;
}): Promise<
  | { ok: true; token: string; refreshToken: string; profiles: ProfileView[]; activeProfile: ProfileView; accountId: string }
  | { ok: false; error: string }
> {
  const refreshToken = String(input.refreshToken || '').trim();
  if (!refreshToken) return { ok: false, error: 'Refresh token is required' };

  const existing = await resolveSessionByRefreshToken(refreshToken);
  if (!existing) return { ok: false, error: 'Refresh session expired' };

  const profiles = await fetchProfiles(existing.accountId);
  if (!profiles.length) return { ok: false, error: 'No active profile mapped' };
  const activeProfile = profiles.find((p) => p.profileId === existing.activeProfileId) || profiles[0];
  const nextSession = await createSession(existing.accountId, activeProfile.profileId);

  await db.query(
    `UPDATE auth_sessions
     SET revoked_at = NOW()
     WHERE id = $1::uuid
       AND revoked_at IS NULL`,
    [existing.sessionId]
  );

  await writeAudit({
    institutionId: activeProfile.tenantId,
    accountId: existing.accountId,
    profileId: activeProfile.profileId,
    eventCode: 'AUTH_SESSION_REFRESH',
    payload: {
      previousSessionId: existing.sessionId,
      sessionId: nextSession.sessionId
    }
  });

  return {
    ok: true,
    token: nextSession.token,
    refreshToken: nextSession.refreshToken,
    profiles,
    activeProfile,
    accountId: existing.accountId
  };
}

export async function logoutSession(input: {
  token: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  const session = await resolveSession(token);
  if (!session) return { ok: false, error: 'Session expired' };

  await db.query(
    `UPDATE auth_sessions
     SET revoked_at = NOW()
     WHERE access_token_hash = $1
       AND revoked_at IS NULL`,
    [hashToken(token)]
  );

  const profiles = await fetchProfiles(session.accountId);
  const active = profiles.find((p) => p.profileId === session.activeProfileId) || profiles[0] || null;
  await writeAudit({
    institutionId: active?.tenantId || null,
    accountId: session.accountId,
    profileId: active?.profileId || null,
    eventCode: 'AUTH_LOGOUT',
    payload: {
      sessionId: session.sessionId
    }
  });
  return { ok: true };
}

export async function requestPasswordReset(input: {
  mobile: string;
}): Promise<{ ok: true; hint: string } | { ok: false; error: string }> {
  const mobile = String(input.mobile || '').trim();
  if (!mobile) return { ok: false, error: 'Mobile is required' };
  const accountResult = await db.query(
    `SELECT id, is_active, is_locked
     FROM auth_accounts
     WHERE mobile = $1`,
    [mobile]
  );
  if (!accountResult.rowCount) return { ok: false, error: 'Account not found' };
  const account = accountResult.rows[0];
  if (!account.is_active) return { ok: false, error: 'Account inactive' };
  if (account.is_locked) return { ok: false, error: 'Account locked' };

  const resetToken = await issuePasswordResetToken(String(account.id));
  return { ok: true, hint: `Password reset token generated. Use ${resetToken} for demo.` };
}

export async function confirmPasswordReset(input: {
  mobile: string;
  resetToken: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const mobile = String(input.mobile || '').trim();
  const resetToken = String(input.resetToken || '').trim();
  const newPassword = String(input.newPassword || '').trim();
  if (!mobile || !resetToken || !newPassword) return { ok: false, error: 'Mobile, resetToken and newPassword are required' };
  if (newPassword.length < 6) return { ok: false, error: 'New password must be at least 6 characters' };

  const tokenHash = hashToken(resetToken);
  const row = await db.query(
    `SELECT pr.id::text AS reset_id, a.id::text AS account_id
     FROM auth_password_reset_tokens pr
     JOIN auth_accounts a
       ON a.id = pr.account_id
      AND a.mobile = $1
      AND a.is_active = TRUE
     WHERE pr.token_hash = $2
       AND pr.used_at IS NULL
       AND pr.expires_at > NOW()
     ORDER BY pr.created_at DESC
     LIMIT 1`,
    [mobile, tokenHash]
  );
  if (!row.rowCount) return { ok: false, error: 'Invalid or expired reset token' };

  const resetId = String(row.rows[0].reset_id || '');
  const accountId = String(row.rows[0].account_id || '');

  await db.query(
    `UPDATE auth_accounts
     SET password_hash = crypt($2, gen_salt('bf')),
         failed_attempts = 0,
         is_locked = FALSE,
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [accountId, newPassword]
  );
  await db.query(`UPDATE auth_password_reset_tokens SET used_at = NOW() WHERE id = $1::uuid`, [resetId]);

  await writeAudit({
    institutionId: null,
    accountId,
    profileId: null,
    eventCode: 'AUTH_PASSWORD_RESET',
    payload: { resetId }
  });
  return { ok: true };
}

export async function selectActiveProfile(input: {
  token: string;
  profileId: string;
}): Promise<{ ok: true; activeProfile: ProfileView } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  const profileId = String(input.profileId || '').trim();
  if (!token || !profileId) return { ok: false, error: 'Token and profileId are required' };

  const session = await resolveSession(token);
  if (!session) return { ok: false, error: 'Session expired' };
  const accountId = session.accountId;

  const profiles = await fetchProfiles(accountId);
  const active = profiles.find((p) => p.profileId === profileId);
  if (!active) return { ok: false, error: 'Profile not found' };

  await db.query(
    `UPDATE auth_sessions
     SET active_profile_id = $2
     WHERE access_token_hash = $1
       AND revoked_at IS NULL`,
    [hashToken(token), profileId]
  );

  await writeAudit({
    institutionId: active.tenantId,
    accountId,
    profileId: active.profileId,
    eventCode: 'AUTH_PROFILE_SWITCH',
    payload: {
      sessionId: session.sessionId,
      switchedToProfileId: active.profileId,
      roleCode: active.roleCode,
      campusId: active.campusId
    }
  });

  return { ok: true, activeProfile: active };
}

export async function getAuthContext(input: {
  token: string;
}): Promise<
  | { ok: true; accountId: string; activeProfile: ProfileView | null; profiles: ProfileView[] }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const session = await resolveSession(token);
  if (!session) return { ok: false, error: 'Session expired' };

  const profiles = await fetchProfiles(session.accountId);
  const activeProfile = profiles.find((p) => p.profileId === session.activeProfileId) || profiles[0] || null;

  return {
    ok: true,
    accountId: session.accountId,
    activeProfile,
    profiles
  };
}

export async function changePassword(input: {
  token: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  const currentPassword = String(input.currentPassword || '');
  const newPassword = String(input.newPassword || '');
  if (!token) return { ok: false, error: 'Token is required' };
  if (!currentPassword || !newPassword) return { ok: false, error: 'Current and new password are required' };
  if (newPassword.length < 6) return { ok: false, error: 'New password must be at least 6 characters' };

  const session = await resolveSession(token);
  if (!session) return { ok: false, error: 'Session expired' };

  const accountCheck = await db.query(
    `SELECT id,
            COALESCE((password_hash = crypt($2, password_hash)), FALSE) AS pass_ok
     FROM auth_accounts
     WHERE id = $1
       AND is_active = TRUE`,
    [session.accountId, currentPassword]
  );
  if (!accountCheck.rowCount || !accountCheck.rows[0].pass_ok) {
    return { ok: false, error: 'Current password is incorrect' };
  }

  await db.query(
    `UPDATE auth_accounts
     SET password_hash = crypt($2, gen_salt('bf')),
         updated_at = NOW()
     WHERE id = $1`,
    [session.accountId, newPassword]
  );

  const ctx = await getAuthContext({ token });
  await writeAudit({
    institutionId: ctx.ok && ctx.activeProfile ? ctx.activeProfile.tenantId : null,
    accountId: session.accountId,
    profileId: ctx.ok && ctx.activeProfile ? ctx.activeProfile.profileId : null,
    eventCode: 'AUTH_PASSWORD_CHANGED',
    payload: {
      sessionId: session.sessionId
    }
  });

  return { ok: true };
}

export async function listActiveRoles(input: {
  token: string;
}): Promise<
  | { ok: true; roles: Array<{ roleCode: string; roleName: string; roleScope: string }> }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const session = await resolveSession(token);
  if (!session) return { ok: false, error: 'Session expired' };

  const result = await db.query(
    `SELECT role_code, role_name, role_scope
     FROM roles
     WHERE is_active = TRUE
     ORDER BY role_name ASC, role_code ASC`
  );

  return {
    ok: true,
    roles: result.rows.map((row: any) => ({
      roleCode: String(row.role_code || ''),
      roleName: String(row.role_name || row.role_code || ''),
      roleScope: String(row.role_scope || '')
    }))
  };
}

function normalizePermissionCode(value: string): string {
  return String(value || '').trim().toLowerCase();
}

function normalizeRoleCode(value: string): string {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

function hasAnyPermission(permissionList: string[], required: string[]): boolean {
  const current = new Set((permissionList || []).map((x) => normalizePermissionCode(x)));
  return (required || []).some((code) => current.has(normalizePermissionCode(code)));
}

function canManageUsersByRole(roleCodes: string[]): boolean {
  const set = new Set((roleCodes || []).map((x) => normalizeRoleCode(x)));
  return Array.from(set).some((code) => COMPANY_ROLE_CODES.has(code) || INSTITUTION_USER_ADMIN_ROLE_CODES.has(code));
}

async function resolveUserManagementAccess(input: {
  token: string;
  targetInstitutionId?: string;
}): Promise<{ ok: true; access: UserMgmtAccess } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const ctx = await getAuthContext({ token });
  if (!ctx.ok || !ctx.activeProfile) return { ok: false, error: ctx.ok ? 'No active profile found' : ctx.error };

  const roleResult = await db.query(
    `SELECT DISTINCT r.role_code
     FROM auth_profile_roles pr
     JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE pr.profile_id = $1::uuid
       AND pr.is_active = TRUE`,
    [ctx.activeProfile.profileId]
  );
  const roleCodes = uniqueSorted(
    roleResult.rows.map((row: any) => normalizeRoleCode(String(row.role_code || ''))).filter(Boolean)
  );
  const isCompanyRole = roleCodes.some((code) => COMPANY_ROLE_CODES.has(code));

  const permissionResult = await db.query(
    `SELECT DISTINCT p.permission_code
     FROM auth_profile_roles pr
     JOIN rbac_role_permissions rp
       ON rp.role_id = pr.role_id
      AND rp.is_active = TRUE
     JOIN rbac_permissions p
       ON p.id = rp.permission_id
      AND p.is_active = TRUE
     WHERE pr.profile_id = $1::uuid
       AND pr.is_active = TRUE`,
    [ctx.activeProfile.profileId]
  );
  const permissions = uniqueSorted(
    permissionResult.rows
      .map((row: any) => normalizePermissionCode(String(row.permission_code || '')))
      .filter(Boolean)
  );

  const canManage = canManageUsersByRole(roleCodes) || hasAnyPermission(permissions, ['users.manage', 'access_control.manage', 'hr.manage', 'masters.manage']);
  const canView = canManage || hasAnyPermission(permissions, ['users.view', 'access_control.view', 'hr.view', 'masters.view']);

  const targetInstitutionId = String(input.targetInstitutionId || '').trim();
  const actorInstitutionId = String(ctx.activeProfile.tenantId || '').trim();
  if (targetInstitutionId && !isCompanyRole && targetInstitutionId !== actorInstitutionId) {
    return { ok: false, error: 'Not authorized for institution' };
  }

  return {
    ok: true,
    access: {
      accountId: String(ctx.accountId),
      profileId: String(ctx.activeProfile.profileId),
      institutionId: actorInstitutionId,
      roleCodes,
      permissions,
      isCompanyRole,
      canView,
      canManage
    }
  };
}

async function resolveUserManagementInstitution(input: {
  token: string;
  institutionId?: string;
  requireManage?: boolean;
}): Promise<{ ok: true; access: UserMgmtAccess; institutionId: string } | { ok: false; error: string }> {
  const target = String(input.institutionId || '').trim();
  const resolved = await resolveUserManagementAccess({
    token: input.token,
    targetInstitutionId: target || undefined
  });
  if (!resolved.ok) return resolved;

  if (input.requireManage ? !resolved.access.canManage : !resolved.access.canView) {
    return { ok: false, error: input.requireManage ? 'Not allowed to manage users' : 'Not allowed to view users' };
  }

  const institutionId = target || resolved.access.institutionId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

  return { ok: true, access: resolved.access, institutionId };
}

export async function listUserManagementInstitutions(input: {
  token: string;
}): Promise<{ ok: true; institutions: Array<{ institutionId: string; code: string; name: string }> } | { ok: false; error: string }> {
  const resolved = await resolveUserManagementAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!resolved.access.canView) return { ok: false, error: 'Not allowed to view users' };

  const result = resolved.access.isCompanyRole
    ? await db.query(
      `SELECT id::text AS institution_id, code, name
       FROM institutions
       WHERE is_active = TRUE
       ORDER BY LOWER(name) ASC, code ASC`
    )
    : await db.query(
      `SELECT id::text AS institution_id, code, name
       FROM institutions
       WHERE id = $1::uuid
         AND is_active = TRUE
       ORDER BY LOWER(name) ASC, code ASC`,
      [resolved.access.institutionId]
    );

  return {
    ok: true,
    institutions: result.rows.map((row: any) => ({
      institutionId: String(row.institution_id || ''),
      code: String(row.code || ''),
      name: String(row.name || '')
    }))
  };
}

export async function listUserManagementRoles(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; roles: Array<{ roleCode: string; roleName: string; roleScope: string }> } | { ok: false; error: string }> {
  const resolved = await resolveUserManagementInstitution({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!resolved.ok) return resolved;

  const result = resolved.access.isCompanyRole
    ? await db.query(
      `SELECT role_code, role_name, role_scope
       FROM roles
       WHERE is_active = TRUE
       ORDER BY role_name ASC, role_code ASC`
    )
    : await db.query(
      `SELECT role_code, role_name, role_scope
       FROM roles
       WHERE is_active = TRUE
         AND role_scope <> 'COMPANY'
       ORDER BY role_name ASC, role_code ASC`
    );

  return {
    ok: true,
    roles: result.rows.map((row: any) => ({
      roleCode: String(row.role_code || ''),
      roleName: String(row.role_name || row.role_code || ''),
      roleScope: String(row.role_scope || '')
    }))
  };
}

export async function listUserManagementCampuses(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; campuses: Array<{ campusId: string; code: string; name: string; isActive: boolean }> } | { ok: false; error: string }> {
  const resolved = await resolveUserManagementInstitution({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!resolved.ok) return resolved;

  const result = await db.query(
    `SELECT id::text AS campus_id, code, name, is_active
     FROM campuses
     WHERE institution_id = $1::uuid
       AND is_active = TRUE
     ORDER BY LOWER(name) ASC, code ASC`,
    [resolved.institutionId]
  );

  return {
    ok: true,
    campuses: result.rows.map((row: any) => ({
      campusId: String(row.campus_id || ''),
      code: String(row.code || ''),
      name: String(row.name || ''),
      isActive: Boolean(row.is_active)
    }))
  };
}

export async function listUsersForManagement(input: {
  token: string;
  institutionId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  roleCode?: string;
  campusId?: string;
  isActive?: boolean;
}): Promise<
  | {
    ok: true;
    institutionId: string;
    page: number;
    pageSize: number;
    total: number;
    users: Array<{
      accountId: string;
      mobile: string;
      displayName: string;
      isActive: boolean;
      campusId: string | null;
      campusName: string | null;
      roleCodes: string[];
      roleNames: string[];
      profileId: string;
    }>;
  }
  | { ok: false; error: string }
> {
  const resolved = await resolveUserManagementInstitution({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!resolved.ok) return resolved;

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(1, Math.min(100, Number(input.pageSize || 10)));
  const offset = (page - 1) * pageSize;
  const search = String(input.search || '').trim().toLowerCase();
  const roleCode = normalizeRoleCode(String(input.roleCode || ''));
  const campusId = String(input.campusId || '').trim();

  const params: Array<string | number | boolean> = [resolved.institutionId];
  const where: string[] = ['p.institution_id = $1::uuid', 'p.is_active = TRUE'];

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    where.push(`(
      LOWER(COALESCE(p.display_name, '')) LIKE $${idx}
      OR LOWER(COALESCE(a.mobile, '')) LIKE $${idx}
      OR LOWER(COALESCE(c.name, '')) LIKE $${idx}
      OR a.id::text LIKE $${idx}
    )`);
  }
  if (roleCode) {
    params.push(roleCode);
    where.push(`EXISTS (
      SELECT 1
      FROM auth_profile_roles pr2
      JOIN roles r2 ON r2.id = pr2.role_id AND r2.is_active = TRUE
      WHERE pr2.profile_id = p.id
        AND pr2.is_active = TRUE
        AND r2.role_code = $${params.length}
    )`);
  }
  if (campusId) {
    params.push(campusId);
    where.push(`p.campus_id = $${params.length}::uuid`);
  }
  if (typeof input.isActive === 'boolean') {
    params.push(Boolean(input.isActive));
    where.push(`a.is_active = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await db.query(
    `SELECT COUNT(DISTINCT p.id) AS total
     FROM auth_profiles p
     JOIN auth_accounts a ON a.id = p.account_id
     LEFT JOIN campuses c ON c.id = p.campus_id
     ${whereSql}`,
    params
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const dataParams = params.slice();
  dataParams.push(pageSize, offset);
  const result = await db.query(
    `SELECT
       a.id::text AS account_id,
       a.mobile,
       a.is_active,
       p.id::text AS profile_id,
       p.display_name,
       p.campus_id::text AS campus_id,
       c.name AS campus_name,
       COALESCE(array_remove(array_agg(DISTINCT r.role_code ORDER BY r.role_code), NULL), ARRAY[]::TEXT[]) AS role_codes,
       COALESCE(array_remove(array_agg(DISTINCT r.role_name ORDER BY r.role_name), NULL), ARRAY[]::TEXT[]) AS role_names
     FROM auth_profiles p
     JOIN auth_accounts a ON a.id = p.account_id
     LEFT JOIN campuses c ON c.id = p.campus_id
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     LEFT JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     ${whereSql}
     GROUP BY a.id, a.mobile, a.is_active, p.id, p.display_name, p.campus_id, c.name
     ORDER BY LOWER(COALESCE(p.display_name, '')) ASC, a.mobile ASC
     LIMIT $${dataParams.length - 1}
     OFFSET $${dataParams.length}`,
    dataParams
  );

  return {
    ok: true,
    institutionId: resolved.institutionId,
    page,
    pageSize,
    total,
    users: result.rows.map((row: any) => ({
      accountId: String(row.account_id || ''),
      mobile: String(row.mobile || ''),
      displayName: String(row.display_name || ''),
      isActive: Boolean(row.is_active),
      campusId: row.campus_id ? String(row.campus_id) : null,
      campusName: row.campus_name ? String(row.campus_name) : null,
      roleCodes: Array.isArray(row.role_codes) ? row.role_codes.map((x: unknown) => String(x || '')) : [],
      roleNames: Array.isArray(row.role_names) ? row.role_names.map((x: unknown) => String(x || '')) : [],
      profileId: String(row.profile_id || '')
    }))
  };
}

export async function upsertUserForManagement(input: {
  token: string;
  institutionId?: string;
  accountId?: string;
  mobile: string;
  displayName?: string;
  isActive?: boolean;
  defaultPassword?: string;
  roleCodes: string[];
  campusIds?: string[];
  primaryCampusId?: string;
}): Promise<{ ok: true; accountId: string; profileId: string; institutionId: string } | { ok: false; error: string }> {
  const resolved = await resolveUserManagementInstitution({
    token: input.token,
    institutionId: input.institutionId,
    requireManage: true
  });
  if (!resolved.ok) return resolved;

  const mobile = String(input.mobile || '').trim();
  if (!/^\d{10,15}$/.test(mobile)) return { ok: false, error: 'Valid mobile is required' };

  const roleCodes = uniqueSorted((input.roleCodes || []).map((x) => normalizeRoleCode(String(x || ''))).filter(Boolean));
  if (!roleCodes.length) return { ok: false, error: 'At least one role is required' };

  const roleResult = await db.query(
    `SELECT id::text AS id, role_code, role_scope
     FROM roles
     WHERE is_active = TRUE
       AND role_code = ANY($1::text[])`,
    [roleCodes]
  );
  if (roleResult.rowCount !== roleCodes.length) return { ok: false, error: 'One or more roles are invalid' };

  const hasCompanyScopedRole = (roleResult.rows as Array<{ role_scope?: string }>).some((row) => String(row.role_scope || '') === 'COMPANY');
  if (hasCompanyScopedRole && !resolved.access.isCompanyRole) {
    return { ok: false, error: 'Only company roles can assign company-scoped roles' };
  }

  const allowedCampusesResult = await db.query(
    `SELECT id::text AS id
     FROM campuses
     WHERE institution_id = $1::uuid
       AND is_active = TRUE`,
    [resolved.institutionId]
  );
  const allowedCampusSet = new Set(allowedCampusesResult.rows.map((row: any) => String(row.id || '')));
  const requestedCampusIds = uniqueSorted((input.campusIds || []).map((x) => String(x || '').trim()).filter(Boolean));
  if (requestedCampusIds.some((id) => !allowedCampusSet.has(id))) {
    return { ok: false, error: 'One or more campuses are invalid for the institution' };
  }
  const preferredPrimary = String(input.primaryCampusId || '').trim();
  const primaryCampusId = preferredPrimary && allowedCampusSet.has(preferredPrimary)
    ? preferredPrimary
    : (requestedCampusIds[0] || '');

  const displayName = String(input.displayName || '').trim() || mobile;
  const defaultPassword = String(input.defaultPassword || '').trim();

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    let accountId = String(input.accountId || '').trim();
    if (accountId) {
      const accountExists = await client.query(`SELECT id::text AS id FROM auth_accounts WHERE id = $1::uuid`, [accountId]);
      if (!accountExists.rowCount) return { ok: false, error: 'accountId not found' };

      if (defaultPassword) {
        await client.query(
          `UPDATE auth_accounts
           SET mobile = $2,
               password_hash = crypt($3, gen_salt('bf')),
               is_active = COALESCE($4, is_active),
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [accountId, mobile, defaultPassword, typeof input.isActive === 'boolean' ? input.isActive : null]
        );
      } else {
        await client.query(
          `UPDATE auth_accounts
           SET mobile = $2,
               is_active = COALESCE($3, is_active),
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [accountId, mobile, typeof input.isActive === 'boolean' ? input.isActive : null]
        );
      }
    } else {
      const existingByMobile = await client.query(
        `SELECT id::text AS id
         FROM auth_accounts
         WHERE mobile = $1
         LIMIT 1`,
        [mobile]
      );
      if (existingByMobile.rowCount) {
        accountId = String(existingByMobile.rows[0].id || '');
        if (defaultPassword) {
          await client.query(
            `UPDATE auth_accounts
             SET password_hash = crypt($2, gen_salt('bf')),
                 is_active = COALESCE($3, is_active),
                 updated_at = NOW()
             WHERE id = $1::uuid`,
            [accountId, defaultPassword, typeof input.isActive === 'boolean' ? input.isActive : null]
          );
        } else if (typeof input.isActive === 'boolean') {
          await client.query(
            `UPDATE auth_accounts
             SET is_active = $2,
                 updated_at = NOW()
             WHERE id = $1::uuid`,
            [accountId, input.isActive]
          );
        }
      } else {
        const starterPassword = defaultPassword || mobile.slice(-6);
        const inserted = await client.query(
          `INSERT INTO auth_accounts (mobile, password_hash, is_mobile_verified, is_active, created_at, updated_at)
           VALUES ($1, crypt($2, gen_salt('bf')), TRUE, COALESCE($3, TRUE), NOW(), NOW())
           RETURNING id::text AS id`,
          [mobile, starterPassword, typeof input.isActive === 'boolean' ? input.isActive : null]
        );
        accountId = String(inserted.rows[0].id || '');
      }
    }

    if (!accountId) return { ok: false, error: 'Unable to resolve account' };

    const existingProfile = await client.query(
      `SELECT id::text AS id
       FROM auth_profiles
       WHERE account_id = $1::uuid
         AND institution_id = $2::uuid
       ORDER BY created_at ASC
       LIMIT 1`,
      [accountId, resolved.institutionId]
    );

    let profileId = '';
    if (existingProfile.rowCount) {
      profileId = String(existingProfile.rows[0].id || '');
      await client.query(
        `UPDATE auth_profiles
         SET display_name = $2,
             campus_id = NULLIF($3, '')::uuid,
             is_active = TRUE,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [profileId, displayName, primaryCampusId]
      );
    } else {
      const insertedProfile = await client.query(
        `INSERT INTO auth_profiles
          (account_id, institution_id, campus_id, display_name, profile_type, is_default, is_active, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, NULLIF($3, '')::uuid, $4, 'SYSTEM', FALSE, TRUE, NOW(), NOW())
         RETURNING id::text AS id`,
        [accountId, resolved.institutionId, primaryCampusId, displayName]
      );
      profileId = String(insertedProfile.rows[0].id || '');
    }

    await client.query(
      `UPDATE auth_profile_roles
       SET is_active = FALSE,
           is_primary = FALSE,
           updated_at = NOW()
       WHERE profile_id = $1::uuid`,
      [profileId]
    );

    const roleRows = roleResult.rows as Array<{ id: string; role_code: string }>;
    for (const roleRow of roleRows) {
      const isPrimary = normalizeRoleCode(roleRow.role_code) === roleCodes[0];
      await client.query(
        `INSERT INTO auth_profile_roles (profile_id, role_id, is_primary, is_active, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, $3, TRUE, NOW(), NOW())
         ON CONFLICT (profile_id, role_id)
         DO UPDATE SET
           is_primary = EXCLUDED.is_primary,
           is_active = TRUE,
           updated_at = NOW()`,
        [profileId, roleRow.id, isPrimary]
      );
    }

    await writeAudit({
      institutionId: resolved.institutionId,
      accountId: resolved.access.accountId,
      profileId: resolved.access.profileId,
      eventCode: accountId === String(input.accountId || '').trim() ? 'USER_PROFILE_UPDATED' : 'USER_PROFILE_UPSERTED',
      moduleCode: 'AUTH_USERS',
      payload: {
        targetAccountId: accountId,
        targetProfileId: profileId,
        roleCodes,
        primaryCampusId: primaryCampusId || null,
        campusIds: requestedCampusIds
      }
    });

    await client.query('COMMIT');
    return { ok: true, accountId, profileId, institutionId: resolved.institutionId };
  } catch (error: any) {
    await client.query('ROLLBACK');
    return { ok: false, error: String(error?.message || 'Failed to upsert user') };
  } finally {
    client.release();
  }
}
