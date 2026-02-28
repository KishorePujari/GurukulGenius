import crypto from 'crypto';
import { db } from '../db.js';
import { env } from '../config.js';

type SessionResult = {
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

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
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

  await db.query(
    `INSERT INTO auth_sessions
      (account_id, active_profile_id, access_token_hash, refresh_token_hash, expires_at, created_at)
     VALUES ($1, $2, $3, $4, NOW() + INTERVAL '12 hours', NOW())`,
    [accountId, activeProfileId, accessHash, refreshHash]
  );

  return { token, refreshToken };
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
