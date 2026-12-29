import crypto from 'crypto';
import {sessionSql} from '../repositories/frequent-reads.js';
import {sharingSession,rotateSharing,type TripScope} from '../repositories/transport.js';
import { db } from '../db.js';
import { transaction } from '../repositories/onboarding.js';
import { env } from '../config.js';
import { profileScope } from './routing.js';

type SessionResult = {
  expiresAt: string;
  sessionId: string;
  token: string;
  refreshToken: string;
};

type ProfileView = {
  academicYearEnd?: string;
  offlineAccessDays: number;
  verifiedAtMs: number;
  profileId: string;
  roleCode: string;
  roleName?: string;
  roleCodes: string[];
  tenantId: string;
  tenantName?: string;
  tenantLogoUrl?: string;
  campusId: string | null;
  campusName?: string | null;
  name: string;
};

type SessionView = {
  device?: Device;
  sessionId: string;
  accountId: string;
  activeProfileId: string | null;
};

type AccountPasswordPolicy = {
  requiresPasswordChange: boolean;
};

type DemoRoleRow = {
  roleCode: string;
  roleName: string;
  usersCount: number;
  displayName?: string;
  description?: string;
};

type UserMgmtAccess = {
  campusScope:string[]|null;
  accountId: string;
  profileId: string;
  institutionId: string;
  roleCodes: string[];
  permissions: string[];
  isCompanyRole: boolean;
  canView: boolean;
  canManage: boolean;
};

const DEMO_EXCLUDED_ROLE_CODES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
const DEMO_PUBLIC_ROLE_META: Record<string, { displayName: string; description: string }> = {
  PARENT: {
    displayName: 'Parent Demo',
    description: 'View attendance, homework, circulars, leaves, and parent-facing journeys.'
  },
  TEACHER: {
    displayName: 'Teacher Demo',
    description: 'Explore attendance marking, homework publishing, circular responses, and class workflows.'
  },
  PRINCIPAL: {
    displayName: 'Principal Demo',
    description: 'Review operations, academics, dashboards, circular compliance, and approvals.'
  },
  SUPER_ADMIN: {
    displayName: 'Admin Demo',
    description: 'Access institution setup, operations, user management, and reporting flows.'
  }
};
const DEMO_PUBLIC_ROLE_PREFERRED_PROFILE: Record<string, string> = {
  PARENT: 'Parent Multi Ward',
  TEACHER: 'Teacher Parent User',
  PRINCIPAL: 'Principal Test',
  SUPER_ADMIN: 'Super Admin Test'
};
const ROLE_MANAGEMENT_RANK: Record<string, number> = {
  COMPANY_CEO: 1000,
  COMPANY_ASSOCIATE: 900,
  CHAIRMAN_FOUNDER: 800,
  SUPER_ADMIN: 700,
  CAMPUS_ADMIN: 600,
  PRINCIPAL: 500,
  VICE_PRINCIPAL: 450,
  HR_ADMIN: 420,
  TEACHER: 400,
  PARENT: 300,
  STUDENT: 200,
  USER: 100
};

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

export async function fetchProfiles(accountId: string, client: Pick<typeof db,'query'> = db): Promise<ProfileView[]> {
  const result = await client.query(
    `SELECT
       p.id AS profile_id,
       p.display_name,
       p.institution_id,
       i.name AS institution_name, i.logo_url, i.offline_access_days,
       (SELECT to_char(min(y.end_date),'YYYY-MM-DD') FROM institution_academic_years y
        WHERE y.institution_id=p.institution_id AND y.is_current AND y.is_active
          AND (statement_timestamp() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN y.start_date AND y.end_date) AS academic_year_end,
       floor(extract(epoch FROM statement_timestamp()) * 1000)::bigint AS verified_at_ms,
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
     LEFT JOIN campuses c ON c.id = p.campus_id AND c.institution_id=p.institution_id AND c.is_active
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     LEFT JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE p.account_id = $1
       AND p.is_active = TRUE
       AND (p.campus_id IS NULL OR c.id IS NOT NULL)
       AND r.id IS NOT NULL
       AND (p.campus_id IS NULL OR c.setup_stage='LIVE' OR EXISTS (
         SELECT FROM auth_profile_roles ar JOIN roles admin ON admin.id=ar.role_id
         WHERE ar.profile_id=p.id AND ar.is_active AND ar.is_primary AND admin.is_active
           AND admin.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER')))
       AND (NOT $2::boolean OR (NOT i.fixture_data AND upper(trim(i.code)) NOT IN ($3,'GURU','DEMO_SCHOOL')
         AND lower(trim(i.name))<>'gurukul genius demo school'))
       AND i.is_active AND (i.launch_state='LIVE' OR (
         i.launch_state IN ('DRAFT','ONBOARDING') AND EXISTS (
           SELECT 1 FROM auth_profile_roles access_role JOIN roles allowed ON allowed.id=access_role.role_id
           WHERE access_role.profile_id=p.id AND access_role.is_active AND allowed.is_active
             AND allowed.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','COMPANY_CEO','COMPANY_ASSOCIATE')
         )))
     GROUP BY p.id, p.display_name, p.institution_id, i.name, i.logo_url, i.offline_access_days, p.campus_id, c.name
     ORDER BY p.last_selected_at DESC NULLS LAST, p.created_at ASC, p.context_parent_id NULLS FIRST, p.id`,
    [accountId,env.NODE_ENV==='production',env.DEMO_INSTITUTION_CODE]
  );

  return result.rows.map((row: any) => {
    const roleCodes = Array.isArray(row.role_codes) ? row.role_codes : [];
    return {
      profileId: String(row.profile_id),
      offlineAccessDays: Number(row.offline_access_days),
      academicYearEnd: row.academic_year_end || undefined,
      verifiedAtMs: Number(row.verified_at_ms),
      roleCode: String(row.primary_role_code || roleCodes[0] || 'USER'),
      roleName: String(row.primary_role_name || ''),
      roleCodes,
      tenantId: String(row.institution_id),
      tenantName: String(row.institution_name || ''),
      tenantLogoUrl: /^\/uploads\/institution-logos\/[a-f0-9-]+\.png$/.test(row.logo_url) ? row.logo_url : undefined,
      campusId: row.campus_id ? String(row.campus_id) : null,
      campusName: row.campus_name ? String(row.campus_name) : null,
      name: String(row.display_name || '')
    };
  });
}

async function resolveSession(token: string): Promise<SessionView | null> {
  const result = await db.query(
    sessionSql,
    [hashToken(token)]
  );
  if (!result.rowCount) return null;
  const pinned = profileScope.getStore();
  if (pinned && pinned !== result.rows[0].active_profile_id) return null;
  return {
    sessionId: String(result.rows[0].id),
    accountId: String(result.rows[0].account_id),
    activeProfileId: result.rows[0].active_profile_id ? String(result.rows[0].active_profile_id) : null
  };
}

async function resolveSessionByRefreshToken(refreshToken: string): Promise<SessionView | null> {
  const result = await db.query(
    `SELECT id, account_id, active_profile_id, installation_hash, mobile_platform
     FROM auth_sessions
     WHERE refresh_token_hash = $1
       AND EXISTS (SELECT FROM auth_accounts a WHERE a.id=auth_sessions.account_id AND a.is_active AND NOT a.is_locked)
       AND revoked_at IS NULL
       AND COALESCE(refresh_expires_at, expires_at) > NOW()
     ORDER BY created_at DESC
     LIMIT 1`,
    [hashToken(refreshToken)]
  );
  if (!result.rowCount) return null;
  return {
    device:result.rows[0].installation_hash ? {hash:result.rows[0].installation_hash,platform:result.rows[0].mobile_platform} : undefined,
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

type Installation = {id:string;platform:'Android'|'iOS';resumeProfile?:string};
type Device = {hash:string;platform:string};
function deviceKey(value?:Installation):Device|undefined {
  return value && {hash:hashToken('installation:'+value.id.toLowerCase()),platform:value.platform};
}
async function createSession(accountId: string, activeProfileId: string, client:Pick<typeof db,'query'>=db,device?:Device): Promise<SessionResult|null> {
  const token = crypto.randomBytes(24).toString('hex');
  const refreshToken = crypto.randomBytes(24).toString('hex');
  const accessHash = hashToken(token);
  const refreshHash = hashToken(refreshToken);

  const accessTtl = parseDurationToIntervalLiteral(env.ACCESS_TOKEN_TTL, 15);
  const refreshDays = Math.max(1, Number(env.REFRESH_TOKEN_TTL_DAYS || 30));
  const inserted = await client.query(
    `INSERT INTO auth_sessions
      (account_id, active_profile_id, access_token_hash, refresh_token_hash, expires_at, refresh_expires_at, created_at,installation_hash,mobile_platform)
     VALUES ($1, $2, $3, $4, NOW() + ($5::INT * (CASE WHEN $6 = 'minutes' THEN INTERVAL '1 minute' WHEN $6 = 'hours' THEN INTERVAL '1 hour' ELSE INTERVAL '1 day' END)), NOW() + ($7::INT * INTERVAL '1 day'), NOW(),$8,$9)
     RETURNING id::text AS session_id, expires_at`,
    [accountId, activeProfileId, accessHash, refreshHash, accessTtl.count, accessTtl.unit, refreshDays,device?.hash,device?.platform]
  );
  if(!inserted.rowCount)return null;

  return {
    sessionId: String(inserted.rows[0]?.session_id || ''),
    expiresAt:new Date(inserted.rows[0].expires_at).toISOString(),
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

async function getAccountPasswordPolicy(accountId: string): Promise<AccountPasswordPolicy> {
  const result = await db.query(
    `SELECT COALESCE(force_password_change, FALSE) AS force_password_change
     FROM auth_accounts
     WHERE id = $1::uuid
     LIMIT 1`,
    [accountId]
  );
  return {
    requiresPasswordChange: Boolean(result.rows[0]?.force_password_change)
  };
}

async function resolveDemoInstitutionId(): Promise<string | null> {
  if (!env.DEMO_MODE_ENABLED) return null;
  const result = await db.query(
    `SELECT id::text AS id
     FROM institutions
     WHERE UPPER(COALESCE(code, '')) = $1
       AND is_active = TRUE
     LIMIT 1`,
    [env.DEMO_INSTITUTION_CODE]
  );
  if (!result.rowCount) return null;
  return String(result.rows[0]?.id || '');
}

export async function listDemoRoles(): Promise<{
  ok: true;
  institutionCode: string;
  roles: DemoRoleRow[];
} | { ok: false; error: string }> {
  if (!env.DEMO_MODE_ENABLED) return { ok: false, error: 'Demo mode is disabled' };
  const institutionId = await resolveDemoInstitutionId();
  if (!institutionId) return { ok: false, error: 'Demo institution is not configured' };

  const result = await db.query(
    `SELECT
       r.role_code::text AS role_code,
       COALESCE(NULLIF(r.role_name, ''), r.role_code)::text AS role_name,
       COUNT(DISTINCT a.id)::int AS users_count
     FROM roles r
     JOIN auth_profile_roles apr
       ON apr.role_id = r.id
      AND apr.is_active = TRUE
     JOIN auth_profiles p
       ON p.id = apr.profile_id
      AND p.is_active = TRUE
      AND p.institution_id = $1::uuid
     JOIN auth_accounts a
       ON a.id = p.account_id
      AND a.is_active = TRUE
      AND a.is_locked = FALSE
     WHERE r.is_active = TRUE
       AND UPPER(r.role_code) <> ALL($2::text[])
     GROUP BY r.role_code, r.role_name
     ORDER BY r.role_code`,
    [institutionId, Array.from(DEMO_EXCLUDED_ROLE_CODES)]
  );

  const allowedRoleCodes = new Set(
    (Array.isArray(env.DEMO_PUBLIC_ROLE_CODES) ? env.DEMO_PUBLIC_ROLE_CODES : [])
      .map((code) => String(code || '').trim().toUpperCase())
      .filter(Boolean)
  );

  const roles = result.rows.map((row: any) => {
    const roleCode = String(row.role_code || '').trim().toUpperCase();
    const roleName = String(row.role_name || row.role_code || '').trim();
    const meta = DEMO_PUBLIC_ROLE_META[roleCode];
    return {
      roleCode,
      roleName,
      usersCount: Number(row.users_count || 0),
      displayName: meta ? meta.displayName : roleName,
      description: meta ? meta.description : `Explore ${roleName || roleCode} workflows in the demo environment.`
    } satisfies DemoRoleRow;
  }).filter((row: DemoRoleRow) => row.roleCode && row.usersCount > 0);

  const filteredRoles = roles
    .filter((row: DemoRoleRow) => !allowedRoleCodes.size || allowedRoleCodes.has(String(row.roleCode || '').toUpperCase()))
    .sort((a: DemoRoleRow, b: DemoRoleRow) => {
      const ai = env.DEMO_PUBLIC_ROLE_CODES.indexOf(String(a.roleCode || '').toUpperCase());
      const bi = env.DEMO_PUBLIC_ROLE_CODES.indexOf(String(b.roleCode || '').toUpperCase());
      const aRank = ai >= 0 ? ai : Number.MAX_SAFE_INTEGER;
      const bRank = bi >= 0 ? bi : Number.MAX_SAFE_INTEGER;
      if (aRank !== bRank) return aRank - bRank;
      return String(a.displayName || a.roleName || a.roleCode).localeCompare(String(b.displayName || b.roleName || b.roleCode));
    });

  return {
    ok: true,
    institutionCode: env.DEMO_INSTITUTION_CODE,
    roles: filteredRoles
  };
}

export async function startDemoSession(input: {
  roleCode: string;
}): Promise<
  | {
    ok: true;
    token: string;
    refreshToken: string;
    profiles: ProfileView[];
    activeProfile: ProfileView;
    requiresPasswordChange: boolean;
    isDemo: true;
    demoRoleCode: string;
    demoRoleName: string;
    demoInstitutionCode: string;
  }
  | { ok: false; error: string }
> {
  if (!env.DEMO_MODE_ENABLED) return { ok: false, error: 'Demo mode is disabled' };
  const roleCode = normalizeRoleCode(input.roleCode);
  if (!roleCode) return { ok: false, error: 'roleCode is required' };
  if (DEMO_EXCLUDED_ROLE_CODES.has(roleCode)) {
    return { ok: false, error: 'Selected role is not allowed in demo mode' };
  }

  const institutionId = await resolveDemoInstitutionId();
  if (!institutionId) return { ok: false, error: 'Demo institution is not configured' };
  const preferredProfileName = String(DEMO_PUBLIC_ROLE_PREFERRED_PROFILE[roleCode] || '').trim();

  const result = await db.query(
    `SELECT
       a.id::text AS account_id,
       p.id::text AS profile_id,
       p.display_name::text AS display_name,
       r.role_code::text AS role_code,
       COALESCE(NULLIF(r.role_name, ''), r.role_code)::text AS role_name
     FROM roles r
     JOIN auth_profile_roles apr
       ON apr.role_id = r.id
      AND apr.is_active = TRUE
     JOIN auth_profiles p
       ON p.id = apr.profile_id
      AND p.is_active = TRUE
      AND p.institution_id = $1::uuid
     JOIN auth_accounts a
       ON a.id = p.account_id
      AND a.is_active = TRUE
      AND a.is_locked = FALSE
     WHERE r.is_active = TRUE
       AND UPPER(r.role_code) = $2
     ORDER BY
       CASE WHEN NULLIF($3, '') IS NOT NULL AND p.display_name = $3 THEN 0 ELSE 1 END,
       apr.is_primary DESC,
       p.created_at ASC
     LIMIT 1`,
    [institutionId, roleCode, preferredProfileName]
  );
  if (!result.rowCount) return { ok: false, error: `Demo account not available for role ${roleCode}` };

  const accountId = String(result.rows[0]?.account_id || '');
  const profileId = String(result.rows[0]?.profile_id || '');
  const roleName = String(result.rows[0]?.role_name || roleCode);

  const profiles = await fetchProfiles(accountId);
  const activeProfile = profiles.find((profile) => profile.profileId === profileId);
  if (!activeProfile) return { ok: false, error: 'Demo account has no active profile' };
  const session = await createSession(accountId, profileId);
  if(!session)return {ok:false,error:'Sign in unavailable'};

  await writeAudit({
    institutionId,
    accountId,
    profileId,
    eventCode: 'AUTH_DEMO_LOGIN',
    moduleCode: 'AUTH',
    payload: {
      roleCode,
      roleName
    }
  });

  return {
    ok: true,
    token: session.token,
    refreshToken: session.refreshToken,
    profiles,
    activeProfile,
    requiresPasswordChange: false,
    isDemo: true,
    demoRoleCode: roleCode,
    demoRoleName: roleName,
    demoInstitutionCode: env.DEMO_INSTITUTION_CODE
  };
}

export async function loginWithPassword(input: {
  installation?: Installation;
  mobile: string;
  password: string;
}): Promise<
  | { ok: true; otpRequired: true; hint: string }
  | {
    ok: true;
    otpRequired: false;
    token: string;
    refreshToken: string;
    profiles: ProfileView[];
    activeProfile: ProfileView;
    requiresPasswordChange: boolean;
  }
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
       COALESCE(force_password_change, FALSE) AS force_password_change,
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

  const activeProfile = profiles.find(p=>p.profileId===input.installation?.resumeProfile) ?? profiles[0];
  const session = await createSession(accountId,activeProfile.profileId,db,deviceKey(input.installation));
  if(!session)return {ok:false,error:'Device access unavailable'};
  return {
    ok: true,
    otpRequired: false,
    ...session,
    profiles,
    activeProfile,
    requiresPasswordChange: Boolean(account.force_password_change)
  };
}

export async function requestLoginOtp(input: {
  mobile: string;
}): Promise<{ ok: true; hint: string } | { ok: false; error: string }> {
  const mobile = String(input.mobile || '').trim();
  if (!mobile) return { ok: false, error: 'Mobile is required' };

  const loginOptions = await getLoginOptions({ mobile });
  if (!loginOptions.ok) return { ok: false, error: loginOptions.error };
  if (!loginOptions.otpEnabled) {
    return { ok: false, error: String(loginOptions.reason || 'OTP Option is not enabled by your institution') };
  }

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

// A session can switch schools. Never let a demo credential unlock an administrator profile.
async function requiresRealCredential(accountId: string) {
  const result = await db.query(`SELECT 1 FROM auth_profiles p
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.account_id=$1 AND p.is_active AND (r.role_code IN ('COMPANY_CEO','COMPANY_ASSOCIATE','SUPER_ADMIN','CAMPUS_ADMIN')
      OR EXISTS(SELECT FROM user_invitations j WHERE j.profile_id=p.id AND j.institution_id=p.institution_id AND j.activated_at IS NOT NULL))
    LIMIT 1`,[accountId]);
  return Boolean(result.rowCount);
}

export async function getLoginOptions(input: {
  mobile: string;
}): Promise<
  | { ok: true; otpEnabled: boolean; reason: string }
  | { ok: false; error: string }
> {
  if (env.NODE_ENV!=='development' || !env.DEMO_MODE_ENABLED)
    return {ok:true,otpEnabled:false,reason:'Sign in with your password.'};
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
  if (!account.is_active) return { ok: true, otpEnabled: false, reason: 'Account inactive.' };
  if (account.is_locked) return { ok: true, otpEnabled: false, reason: 'Account locked.' };

  if (await requiresRealCredential(accountId)) {
    return { ok:true, otpEnabled:false, reason:'Sign in with your administrator password.' };
  }
  const profileRows = await db.query(
    `SELECT DISTINCT p.institution_id::text AS institution_id,
            COALESCE(i.otp_login_enabled, TRUE) AS otp_login_enabled
     FROM auth_profiles p
     JOIN institutions i
       ON i.id = p.institution_id
      AND i.is_active = TRUE
     WHERE p.account_id = $1::uuid
       AND p.is_active = TRUE`,
    [accountId]
  );

  if (!profileRows.rowCount) {
    return { ok: true, otpEnabled: false, reason: 'No active institution profile mapped.' };
  }

  const institutions = profileRows.rows.map((row: any) => ({
    institutionId: String(row.institution_id || '').trim(),
    institutionOtpEnabled: Boolean(row.otp_login_enabled)
  }));
  const institutionIds = institutions.map((x: { institutionId: string }) => x.institutionId).filter(Boolean);

  const otpCapabilityCodes = ['AUTH_LOGIN_OTP', 'OTP_LOGIN', 'AUTH_OTP_LOGIN', 'LOGIN_OTP'];
  const smsCapabilityCodes = ['SMS_INTEGRATION'];
  const capabilityCodes = Array.from(new Set([...otpCapabilityCodes, ...smsCapabilityCodes]));
  let hasCapabilityRows = false;
  const productCapability = new Map<string, boolean>();
  const institutionCapability = new Map<string, Map<string, boolean>>();

  if (institutionIds.length) {
    const capabilityResult = await db.query(
      `SELECT feature_code, scope_type, scope_ref_id::text AS scope_ref_id, is_enabled
       FROM feature_flags
       WHERE feature_code = ANY($1::text[])
         AND (
           (scope_type = 'PRODUCT' AND scope_ref_id IS NULL)
           OR (scope_type = 'INSTITUTION' AND scope_ref_id = ANY($2::uuid[]))
         )`,
      [capabilityCodes, institutionIds]
    );

    hasCapabilityRows = capabilityResult.rowCount > 0;
    capabilityResult.rows.forEach((row: any) => {
      const featureCode = String(row.feature_code || '').trim().toUpperCase();
      const scopeType = String(row.scope_type || '').trim().toUpperCase();
      const enabled = Boolean(row.is_enabled);
      if (!featureCode) return;
      if (scopeType === 'PRODUCT') {
        productCapability.set(featureCode, enabled);
        return;
      }
      if (scopeType === 'INSTITUTION') {
        const institutionId = String(row.scope_ref_id || '').trim();
        if (!institutionId) return;
        const bucket = institutionCapability.get(institutionId) || new Map<string, boolean>();
        bucket.set(featureCode, enabled);
        institutionCapability.set(institutionId, bucket);
      }
    });
  }

  const resolveFeatureForInstitution = (institutionId: string, featureCodes: string[]): boolean => {
    const candidates = featureCodes
      .map((x) => String(x || '').trim().toUpperCase())
      .filter(Boolean);
    if (!candidates.length) return true;
    const institutionRows = institutionCapability.get(institutionId);
    if (institutionRows && institutionRows.size) {
      let seen = false;
      for (const code of candidates) {
        if (institutionRows.has(code)) {
          seen = true;
          if (Boolean(institutionRows.get(code))) return true;
        }
      }
      if (seen) return false;
    }
    if (productCapability.size) {
      let seen = false;
      for (const code of candidates) {
        if (productCapability.has(code)) {
          seen = true;
          if (Boolean(productCapability.get(code))) return true;
        }
      }
      if (seen) return false;
    }
    return true;
  };

  const otpCapabilityEnabledForInstitution = (institutionId: string): boolean => {
    if (!hasCapabilityRows) return true;
    return resolveFeatureForInstitution(institutionId, otpCapabilityCodes);
  };

  const smsCapabilityEnabledForInstitution = (institutionId: string): boolean => {
    if (!hasCapabilityRows) return true;
    return resolveFeatureForInstitution(institutionId, smsCapabilityCodes);
  };

  const featureEnabledForInstitution = (institutionId: string): boolean =>
    otpCapabilityEnabledForInstitution(institutionId) && smsCapabilityEnabledForInstitution(institutionId);

  const otpEnabled = institutions.some(
    (row: { institutionId: string; institutionOtpEnabled: boolean }) => row.institutionOtpEnabled && featureEnabledForInstitution(row.institutionId)
  );
  if (otpEnabled) return { ok: true, otpEnabled: true, reason: '' };

  const institutionDisabled = institutions.every((row: { institutionOtpEnabled: boolean }) => !row.institutionOtpEnabled);
  if (institutionDisabled) {
    return { ok: true, otpEnabled: false, reason: 'OTP Option is not enabled by your institution' };
  }
  if (hasCapabilityRows) {
    const anyOtpCapabilityEnabled = institutions.some(
      (row: { institutionId: string }) => otpCapabilityEnabledForInstitution(row.institutionId)
    );
    const anySmsCapabilityEnabled = institutions.some(
      (row: { institutionId: string }) => smsCapabilityEnabledForInstitution(row.institutionId)
    );
    if (!anySmsCapabilityEnabled) {
      return { ok: true, otpEnabled: false, reason: 'OTP via SMS is disabled by your institution' };
    }
    if (!anyOtpCapabilityEnabled) {
      return { ok: true, otpEnabled: false, reason: 'OTP Option is not enabled by your institution' };
    }
    return { ok: true, otpEnabled: false, reason: 'OTP Option is not enabled by your institution' };
  }

  return { ok: true, otpEnabled: false, reason: 'OTP Option is not enabled by your institution' };
}

export async function verifyLoginOtp(input: {
  installation?: Installation;
  mobile: string;
  otp: string;
}): Promise<
  | {
    ok: true;
    token: string;
    refreshToken: string;
    profiles: ProfileView[];
    activeProfile: ProfileView;
    requiresPasswordChange: boolean;
  }
  | { ok: false; error: string }
> {
  const mobile = String(input.mobile || '').trim();
  const otp = String(input.otp || '').trim();
  if (env.NODE_ENV!=='development' || !env.DEMO_MODE_ENABLED)
    return {ok:false,error:'Sign in with your password.'};
  if (!mobile || !otp) return { ok: false, error: 'Mobile and OTP are required' };

  const accountResult = await db.query(
    `SELECT id, is_active, is_locked, COALESCE(force_password_change, FALSE) AS force_password_change
     FROM auth_accounts
     WHERE mobile = $1`,
    [mobile]
  );
  if (!accountResult.rowCount) return { ok: false, error: 'Invalid OTP' };
  const account = accountResult.rows[0];
  const accountId = String(account.id);
  if (!account.is_active || account.is_locked) return { ok: false, error: 'Account not eligible for login' };

  if (await requiresRealCredential(accountId)) return { ok:false, error:'Sign in with your administrator password.' };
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
  const claim=await db.query(`UPDATE auth_otps SET consumed_at = NOW() WHERE id = $1 AND consumed_at IS NULL AND expires_at>now()`, [otpId]);
  if (!claim.rowCount) return {ok:false,error:'Invalid OTP'};

  const profiles = await fetchProfiles(accountId);
  if (!profiles.length) return { ok: false, error: 'No active profile mapped' };
  const activeProfile = profiles.find(p=>p.profileId===input.installation?.resumeProfile) ?? profiles[0];
  const session = await createSession(accountId,activeProfile.profileId,db,deviceKey(input.installation));
  if(!session)return {ok:false,error:'Device access unavailable'};

  return {
    ok: true,
    ...session,
    profiles,
    activeProfile,
    requiresPasswordChange: Boolean(account.force_password_change)
  };
}

export async function refreshSession(input: {
  refreshToken: string;
}): Promise<
  | {
    ok: true;
    expiresAt:string;
    token: string;
    refreshToken: string;
    profiles: ProfileView[];
    activeProfile: ProfileView;
    accountId: string;
    requiresPasswordChange: boolean;
  }
  | { ok: false; error: string }
> {
  const refreshToken = String(input.refreshToken || '').trim();
  if (!refreshToken) return { ok: false, error: 'Refresh token is required' };

  const existing = await resolveSessionByRefreshToken(refreshToken);
  if (!existing) return { ok: false, error: 'Refresh session expired' };

  const profiles = await fetchProfiles(existing.accountId);
  if (!profiles.length) return { ok: false, error: 'No active profile mapped' };
  const activeProfile = profiles.find((p) => p.profileId === existing.activeProfileId);
  if (!activeProfile) return { ok:false, error:'Institution unavailable. Sign in again.' };
  const accountPolicy = await getAccountPasswordPolicy(existing.accountId);
  const nextSession=await transaction(async client=>{
    const eligible = await client.query('SELECT id FROM auth_accounts WHERE id=$1 AND is_active AND NOT is_locked FOR UPDATE',[existing.accountId]);
    if (!eligible.rowCount) return null;
    const claim=await client.query(
      `UPDATE auth_sessions SET revoked_at=NOW()
       WHERE id=$1 AND account_id=$2 AND active_profile_id=$3 AND revoked_at IS NULL
         AND COALESCE(refresh_expires_at,expires_at)>NOW()`,
      [existing.sessionId,existing.accountId,activeProfile.profileId]);
    if(!claim.rowCount)return null;
    const next=await createSession(existing.accountId,activeProfile.profileId,client,existing.device);
    if(!next)return null;
    await rotateSharing(client,activeProfile.tenantId,existing.sessionId,next.sessionId);
    return next;
  });
  if (!nextSession) return {ok:false,error:'Refresh session expired'};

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
    expiresAt:nextSession.expiresAt,
    refreshToken: nextSession.refreshToken,
    profiles,
    activeProfile,
    accountId: existing.accountId,
    requiresPasswordChange: accountPolicy.requiresPasswordChange
  };
}

export async function logoutSession(input: {
  token: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  // An expired access token can only revoke its own remaining refresh grant.
  const revoked = await db.query(
    `UPDATE auth_sessions SET revoked_at = NOW()
     WHERE access_token_hash = $1 AND revoked_at IS NULL
     RETURNING id AS "sessionId",account_id AS "accountId",active_profile_id AS "activeProfileId"`,
    [hashToken(token)]
  );
  const session:SessionView|undefined=revoked.rows[0];
  if (!session) return {ok:false,error:'Session expired'};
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
  if (env.AUTH_DEBUG_HINTS && !await requiresRealCredential(String(account.id))) {
    return { ok: true, hint: `Password reset token generated. Use ${resetToken} for demo.` };
  }
  return { ok: true, hint: 'If account exists, reset instructions were sent.' };
}

export async function requestPasswordResetWithRecovery(input: {
  mobile: string;
  institutionCode?: string;
  identityType: 'STUDENT_ADMISSION' | 'STAFF_EMPLOYEE';
  identityValue: string;
  dateOfBirth: string;
}): Promise<{ ok: true; hint: string; resetToken?: string } | { ok: false; error: string }> {
  const mobile = String(input.mobile || '').trim();
  const institutionCode = String(input.institutionCode || '').trim().toUpperCase();
  const identityType = String(input.identityType || '').trim().toUpperCase();
  const identityValue = String(input.identityValue || '').trim();
  const dateOfBirth = String(input.dateOfBirth || '').trim();

  if (!mobile || !identityType || !identityValue || !dateOfBirth) {
    return { ok: false, error: 'Mobile, identity and date of birth are required' };
  }
  if (!/^\d{10,15}$/.test(mobile)) return { ok: false, error: 'Valid mobile is required' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return { ok: false, error: 'Valid dateOfBirth (YYYY-MM-DD) is required' };
  if (identityType !== 'STUDENT_ADMISSION' && identityType !== 'STAFF_EMPLOYEE') {
    return { ok: false, error: 'Invalid identityType' };
  }

  const accountResult = await db.query(
    `SELECT id, is_active, is_locked
     FROM auth_accounts
     WHERE mobile = $1`,
    [mobile]
  );
  if (!accountResult.rowCount) return { ok: false, error: 'Recovery verification failed' };
  const account = accountResult.rows[0];
  const accountId = String(account.id || '');
  if (!account.is_active) return { ok: false, error: 'Account inactive' };
  if (account.is_locked) return { ok: false, error: 'Account locked' };

  const institutionRows = institutionCode
    ? await db.query(
      `SELECT p.institution_id::text AS institution_id
       FROM auth_profiles p
       JOIN institutions i ON i.id = p.institution_id
       WHERE p.account_id = $1::uuid
         AND p.is_active = TRUE
         AND i.is_active = TRUE
         AND UPPER(COALESCE(i.code, '')) = $2
       GROUP BY p.institution_id`,
      [accountId, institutionCode]
    )
    : await db.query(
      `SELECT p.institution_id::text AS institution_id
       FROM auth_profiles p
       JOIN institutions i ON i.id = p.institution_id
       WHERE p.account_id = $1::uuid
         AND p.is_active = TRUE
         AND i.is_active = TRUE
       GROUP BY p.institution_id`,
      [accountId]
    );
  if (!institutionRows.rowCount) return { ok: false, error: 'Recovery verification failed' };

  const verifiedInstitutions: string[] = [];
  for (const row of institutionRows.rows as any[]) {
    const institutionId = String(row.institution_id || '');
    if (!institutionId) continue;

    if (identityType === 'STUDENT_ADMISSION') {
      const check = await db.query(
        `SELECT 1
         FROM students s
         LEFT JOIN student_parents sp
           ON sp.student_id = s.id
         WHERE s.institution_id = $1::uuid
           AND UPPER(COALESCE(s.admission_number, '')) = UPPER($2)
           AND s.date_of_birth = $3::date
           AND (
             s.student_mobile = $4 OR s.import_mobile_lookup=contact_index($4)
             OR (sp.mobile_number = $4 OR sp.mobile_lookup = contact_index($4))
           )
         LIMIT 1`,
        [institutionId, identityValue, dateOfBirth, mobile]
      );
      if (check.rowCount > 0) verifiedInstitutions.push(institutionId);
      continue;
    }

    const check = await db.query(
      `SELECT 1
       FROM staff st
       LEFT JOIN staff_contacts sc
         ON sc.staff_id = st.id
       WHERE st.institution_id = $1::uuid
         AND UPPER(COALESCE(st.employee_code, '')) = UPPER($2)
         AND st.date_of_birth = $3::date
         AND (
           (sc.mobile_primary = $4 OR sc.mobile_lookup = contact_index($4))
           OR COALESCE(sc.mobile_alternate, '') = $4
         )
       LIMIT 1`,
      [institutionId, identityValue, dateOfBirth, mobile]
    );
    if (check.rowCount > 0) verifiedInstitutions.push(institutionId);
  }

  if (!verifiedInstitutions.length) return { ok: false, error: 'Recovery verification failed' };
  if (verifiedInstitutions.length > 1) {
    return { ok: false, error: 'Multiple institutions matched this account. Contact your institution admin.' };
  }

  const resetToken = await issuePasswordResetToken(accountId);
  return {
    ok: true,
    hint: 'Recovery verified. You can now set a new password.',
    resetToken
  };
}

async function resolveInstitutionByCode(institutionCode: string): Promise<string | null> {
  const result = await db.query(
    `SELECT id::text AS id
     FROM institutions
     WHERE UPPER(COALESCE(code, '')) = $1
       AND is_active = TRUE
     LIMIT 1`,
    [String(institutionCode || '').trim().toUpperCase()]
  );
  if (!result.rowCount) return null;
  return String(result.rows[0]?.id || '');
}

async function resolveAccountByMobileInInstitution(input: {
  mobile: string;
  institutionId: string;
}): Promise<string | null> {
  const result = await db.query(
    `SELECT a.id::text AS account_id
     FROM auth_accounts a
     JOIN auth_profiles p
       ON p.account_id = a.id
      AND p.institution_id = $2::uuid
      AND p.is_active = TRUE
     WHERE a.mobile = $1
       AND a.is_active = TRUE
     LIMIT 1`,
    [String(input.mobile || '').trim(), String(input.institutionId || '').trim()]
  );
  if (!result.rowCount) return null;
  return String(result.rows[0]?.account_id || '');
}

export async function requestPasswordResetAdminApproval(input: {
  mobile: string;
  institutionCode?: string;
  identityType?: 'STUDENT_ADMISSION' | 'STAFF_EMPLOYEE';
  identityValue?: string;
  dateOfBirth?: string;
  reason?: string;
}): Promise<{ ok: true; requestId: string; hint: string } | { ok: false; error: string }> {
  const mobile = String(input.mobile || '').trim();
  const institutionCode = String(input.institutionCode || '').trim().toUpperCase();
  const identityType = String(input.identityType || '').trim().toUpperCase();
  const identityValue = String(input.identityValue || '').trim();
  const dateOfBirth = String(input.dateOfBirth || '').trim();
  const reason = String(input.reason || '').trim();

  if (!mobile) return { ok: false, error: 'Mobile is required' };
  if (!/^\d{10,15}$/.test(mobile)) return { ok: false, error: 'Valid mobile is required' };
  if (identityType && identityType !== 'STUDENT_ADMISSION' && identityType !== 'STAFF_EMPLOYEE') {
    return { ok: false, error: 'Invalid identityType' };
  }
  if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    return { ok: false, error: 'Valid dateOfBirth (YYYY-MM-DD) is required' };
  }

  let institutionId = '';
  if (institutionCode) {
    const resolved = await resolveInstitutionByCode(institutionCode);
    if (!resolved) return { ok: false, error: 'Invalid institution code' };
    institutionId = resolved;
  } else {
    const scope = await db.query(
      `SELECT p.institution_id::text AS institution_id
       FROM auth_accounts a
       JOIN auth_profiles p
         ON p.account_id = a.id
        AND p.is_active = TRUE
       JOIN institutions i
         ON i.id = p.institution_id
        AND i.is_active = TRUE
       WHERE a.mobile = $1
         AND a.is_active = TRUE
       GROUP BY p.institution_id`,
      [mobile]
    );
    if (!scope.rowCount) return { ok: false, error: 'No active institution mapping found for this mobile' };
    if (scope.rowCount > 1) return { ok: false, error: 'Multiple institutions found. Contact your institution admin.' };
    institutionId = String(scope.rows[0]?.institution_id || '');
  }
  const accountId = await resolveAccountByMobileInInstitution({ mobile, institutionId });
  if(!accountId)return {ok:false,error:'Unable to request password reset for this institution.'};

  const inserted = await db.query(
    `INSERT INTO auth_password_reset_approval_requests
      (institution_id, account_id, mobile, identity_type, identity_value, date_of_birth, request_reason, status, requested_payload_json, requested_at, created_at, updated_at)
     VALUES
      ($1::uuid, NULLIF($2, '')::uuid, $3, NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, '')::date, NULLIF($7, ''), 'PENDING', $8::jsonb, NOW(), NOW(), NOW())
     RETURNING id::text AS request_id`,
    [
      institutionId,
      accountId || '',
      mobile,
      identityType,
      identityValue,
      dateOfBirth,
      reason,
      JSON.stringify({
        institutionCode,
        identityType: identityType || null,
        identityValue: identityValue || null,
        dateOfBirth: dateOfBirth || null
      })
    ]
  );
  const requestId = String(inserted.rows[0]?.request_id || '');
  return {
    ok: true,
    requestId,
    hint: `Approval request submitted. Request ID: ${requestId}`
  };
}

// Reuse the same target policy for counting, listing and atomically reviewing requests.
function reviewScope(actor:UserMgmtAccess){
  const rank=maxRoleManagementRank(actor.roleCodes);
  const peers=Object.keys(ROLE_MANAGEMENT_RANK).filter(code=>roleManagementRank(code)>=rank);
  return [actor.accountId,actor.campusScope,peers,actor.isCompanyRole];
}
const reviewable=`r.account_id<>$2::uuid AND EXISTS (
  SELECT FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id
  WHERE p.account_id=r.account_id AND p.institution_id=r.institution_id AND p.is_active
    AND a.mobile=r.mobile AND a.is_active AND NOT a.is_locked
    AND ($4::text[] IS NOT NULL AND NOT EXISTS (
      SELECT FROM auth_profile_roles pr JOIN roles role ON role.id=pr.role_id
      WHERE pr.profile_id=p.id AND pr.is_active AND role.is_active AND role.role_code=ANY($4)))
    AND ($5::boolean OR NOT EXISTS (SELECT FROM auth_profiles other
      WHERE other.account_id=a.id AND other.id<>p.id))
    AND ($3::uuid[] IS NULL OR (p.campus_id=ANY($3) AND NOT EXISTS (
      SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.is_active AND NOT(m.campus_id=ANY($3)))))
)`;

export async function listPasswordResetApprovalRequests(input: {
  token: string;
  institutionId?: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  page?: number;
  pageSize?: number;
}): Promise<{
  ok: true;
  institutionId: string;
  page: number;
  pageSize: number;
  total: number;
  requests: Array<{
    requestId: string;
    mobile: string;
    status: string;
    identityType: string | null;
    identityValueMasked: string | null;
    dateOfBirth: string | null;
    requestReason: string | null;
    requestedAt: string;
    reviewedAt: string | null;
    reviewedByAccountId: string | null;
  }>;
} | { ok: false; error: string }> {
  const resolved = await resolveUserManagementInstitution({
    token: input.token,
    institutionId: input.institutionId,
    requireManage: true
  });
  if (!resolved.ok) return resolved;

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(input.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const status = String(input.status || '').trim().toUpperCase();
  const validStatus = status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ? status : '';

  const where=`WHERE r.institution_id=$1::uuid AND ${reviewable}${validStatus?' AND r.status=$6':''}`;
  const params=[resolved.institutionId,...reviewScope(resolved.access),...(validStatus?[validStatus]:[])];
  const countSql = `SELECT COUNT(*)::int AS total FROM auth_password_reset_approval_requests r ${where}`;
  const totalResult = await db.query(countSql, params);
  const total = Number(totalResult.rows[0]?.total || 0);

  const dataParams = [...params, pageSize, offset];
  const result = await db.query(
    `SELECT
       id::text AS request_id,
       mobile,
       status,
       identity_type,
       identity_value,
       date_of_birth::text AS date_of_birth,
       request_reason,
       requested_at::text AS requested_at,
       reviewed_at::text AS reviewed_at,
       reviewed_by_account_id::text AS reviewed_by_account_id
     FROM auth_password_reset_approval_requests r
     ${where}
     ORDER BY requested_at DESC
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
    requests: result.rows.map((row: any) => {
      const identityValue = String(row.identity_value || '').trim();
      const masked = identityValue
        ? `${'*'.repeat(Math.max(0, identityValue.length - 4))}${identityValue.slice(-4)}`
        : null;
      return {
        requestId: String(row.request_id || ''),
        mobile: String(row.mobile || ''),
        status: String(row.status || ''),
        identityType: row.identity_type ? String(row.identity_type) : null,
        identityValueMasked: masked,
        dateOfBirth: row.date_of_birth ? String(row.date_of_birth) : null,
        requestReason: row.request_reason ? String(row.request_reason) : null,
        requestedAt: String(row.requested_at || ''),
        reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
        reviewedByAccountId: row.reviewed_by_account_id ? String(row.reviewed_by_account_id) : null
      };
    })
  };
}

export async function reviewPasswordResetApprovalRequest(input: {
  token: string;
  requestId: string;
  decision: 'APPROVE' | 'REJECT';
  reviewNotes?: string;
}): Promise<{ ok: true; hint: string } | { ok: false; error: string }> {
  const requestId = String(input.requestId || '').trim();
  const decision = String(input.decision || '').trim().toUpperCase();
  const reviewNotes = String(input.reviewNotes || '').trim();
  if (!requestId) return { ok: false, error: 'requestId is required' };
  if (decision !== 'APPROVE' && decision !== 'REJECT') return { ok: false, error: 'Invalid decision' };

  const actor=await resolveUserManagementAccess({token:input.token});
  if(!actor.ok||!actor.access.canManage)return {ok:false,error:'Not allowed to review requests'};
  const target=await db.query(
    `SELECT institution_id FROM auth_password_reset_approval_requests
      WHERE id=$1 AND (institution_id=$2 OR $3::boolean)`,[requestId,actor.access.institutionId,actor.access.isCompanyRole]);
  if(!target.rowCount)return {ok:false,error:'Not allowed to review request'};
  const institutionId=target.rows[0].institution_id;
  const resolved=await resolveUserManagementInstitution({token:input.token,institutionId,requireManage:true});
  if(!resolved.ok)return resolved;
  const resetToken=crypto.randomBytes(24).toString('hex');
  const result=await db.query(
    `WITH reviewed AS (
      UPDATE auth_password_reset_approval_requests r
      SET status=$7,review_notes=NULLIF($8,''),reviewed_at=now(),reviewed_by_account_id=$2,updated_at=now()
      WHERE r.institution_id=$1 AND r.id=$6 AND r.status='PENDING' AND ${reviewable}
      RETURNING r.account_id
    ), issued AS (
      INSERT INTO auth_password_reset_tokens(account_id,token_hash,expires_at,created_at)
      SELECT account_id,$9,now()+$10::int*interval '1 minute',now() FROM reviewed WHERE $7='APPROVED'
    ) SELECT account_id FROM reviewed`,
    [institutionId,...reviewScope(resolved.access),requestId,decision==='APPROVE'?'APPROVED':'REJECTED',
      reviewNotes,hashToken(resetToken),env.OTP_TTL_MINUTES]);
  if(!result.rowCount)return {ok:false,error:'Not allowed to review request'};
  const accountId=result.rows[0].account_id;
  await writeAudit({
    institutionId,
    accountId: resolved.access.accountId,
    profileId: resolved.access.profileId,
    eventCode: decision==='APPROVE'?'AUTH_PASSWORD_RESET_APPROVAL_APPROVED':'AUTH_PASSWORD_RESET_APPROVAL_REJECTED',
    moduleCode: 'AUTH',
    payload: {
      requestId,
      targetAccountId: accountId
    }
  });

  if(decision==='REJECT')return {ok:true,hint:'Password reset request rejected.'};
  if (env.AUTH_DEBUG_HINTS && !await requiresRealCredential(accountId)) {
    return { ok: true, hint: `Approved. Reset token: ${resetToken}` };
  }
  return { ok: true, hint: 'Password reset request approved.' };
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
         force_password_change = TRUE,
         force_password_change_set_at = NOW(),
         force_password_change_reason = 'FORGOT_PASSWORD_RESET',
         password_state = 'RESET_REQUIRED',
         password_changed_at = NULL,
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

  const switched=await db.query(
    `WITH changed AS (UPDATE auth_sessions
     SET active_profile_id = $2
     WHERE access_token_hash = $1
       AND active_profile_id IS NOT DISTINCT FROM $6::uuid
       AND account_id=$3 AND id=$4 AND revoked_at IS NULL AND expires_at>now()
       AND EXISTS(SELECT FROM auth_profiles p JOIN institutions i ON i.id=p.institution_id AND i.is_active
         JOIN auth_profile_roles ar ON ar.profile_id=p.id AND ar.is_active
         JOIN roles r ON r.id=ar.role_id AND r.is_active AND r.role_code=$7
         WHERE p.id=$2 AND p.account_id=$3 AND p.is_active AND p.institution_id=$5
           AND p.campus_id IS NOT DISTINCT FROM $8::uuid)
       RETURNING active_profile_id)
     UPDATE auth_profiles SET last_selected_at=clock_timestamp()
       WHERE id IN (SELECT active_profile_id FROM changed) AND account_id=$3 AND institution_id=$5`,
    [hashToken(token), profileId,accountId,session.sessionId,active.tenantId,session.activeProfileId,active.roleCode,active.campusId]
  );
  if(!switched.rowCount)return {ok:false,error:'Session or profile unavailable'};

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
},tripUpload?:TripScope): Promise<
  | {
    ok: true;
    accountId: string;
    activeProfile: ProfileView | null;
    profiles: ProfileView[];
    requiresPasswordChange: boolean;
  }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const grant=tripUpload && token.startsWith('trip_') ? await sharingSession(tripUpload,hashToken(token)):null;
  const session = grant ? {accountId:grant.account_id,activeProfileId:grant.active_profile_id} : await resolveSession(token);
  if (!session) return { ok: false, error: 'Session expired' };

  const profiles = await fetchProfiles(session.accountId);
  const activeProfile = profiles.find((p) => p.profileId === session.activeProfileId);
  if (!activeProfile) return { ok:false, error:'Institution unavailable. Sign in again.' };
  if (profileScope.getStore() && activeProfile?.profileId !== profileScope.getStore()) {
    return { ok: false, error: 'Active profile changed' };
  }
  const accountPolicy = await getAccountPasswordPolicy(session.accountId);

  return {
    ok: true,
    accountId: session.accountId,
    activeProfile,
    profiles,
    requiresPasswordChange: accountPolicy.requiresPasswordChange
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

  const changed = await transaction(async client => {
    const account = await client.query(
      `SELECT id FROM auth_accounts WHERE id=$1 AND is_active AND NOT is_locked
       AND password_hash=crypt($2,password_hash) FOR UPDATE`, [session.accountId,currentPassword]);
    if (!account.rowCount) return false;
    const live = await client.query(
      'SELECT id FROM auth_sessions WHERE id=$1 AND account_id=$2 AND revoked_at IS NULL AND expires_at>now() FOR UPDATE',
      [session.sessionId,session.accountId]);
    if (!live.rowCount) return false;
    await client.query("SELECT set_config('gg.retain_session',$1,true)",[session.sessionId]);
    await client.query(
    `UPDATE auth_accounts
     SET password_hash = crypt($2, gen_salt('bf')),
         force_password_change = FALSE,
         force_password_change_set_at = NULL,
         force_password_change_reason = NULL,
         password_state = 'USER_SET',
         password_changed_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [session.accountId, newPassword]
    );
    return true;
  });
  if (!changed) return {ok:false,error:'Current password is incorrect or session expired'};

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

function roleManagementRank(roleCode: string): number {
  const code = normalizeRoleCode(roleCode);
  if (!code) return 10;
  return Number(ROLE_MANAGEMENT_RANK[code] || 10);
}

function maxRoleManagementRank(roleCodes: string[]): number {
  const codes = Array.isArray(roleCodes) ? roleCodes : [];
  return codes.reduce((max, code) => Math.max(max, roleManagementRank(code)), 0);
}

async function resolveUserManagementAccess(input: {
  token: string;
  targetInstitutionId?: string;
}): Promise<{ ok: true; access: UserMgmtAccess } | { ok: false; error: string }> {
  // Deferred because the tenant resolver itself uses getAuthContext.
  const { resolveTenantAccessFromToken } = await import('./tenant-access-service.js');
  const resolved = await resolveTenantAccessFromToken(input);
  if (!resolved.ok) return resolved;
  const { accountId, profileId, tenantId, roleCodes, permissions, isCompanyRole } = resolved.access;
  const canManage = permissions.includes('users.manage');
  return {
    ok: true,
    access: {
      accountId, profileId, institutionId: tenantId, roleCodes:[resolved.access.roleCode], permissions, isCompanyRole,
      campusScope:isCompanyRole||['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(resolved.access.roleCode)
        ? null : resolved.access.allowedCampusIds,
      canManage, canView: canManage || permissions.includes('users.view')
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
       AND is_active = TRUE AND ($2::uuid[] IS NULL OR id=ANY($2))
     ORDER BY LOWER(name) ASC, code ASC`,
    [resolved.institutionId,resolved.access.campusScope]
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
      primaryCampusId: string | null;
      primaryCampusName: string | null;
      campusId: string | null;
      campusName: string | null;
      campusIds: string[];
      campusNames: string[];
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
  const where: string[] = ['p.institution_id = $1::uuid', 'p.is_active = TRUE','p.context_parent_id IS NULL'];
  const scope=resolved.access.campusScope;
  if(scope){
    if(campusId&&!scope.includes(campusId))return {ok:false,error:'Not allowed for campus'};
    params.push(scope.join(','));
    const allowed="string_to_array($2, ',')::uuid[]";
    where.push(`p.campus_id=ANY(${allowed}) AND NOT EXISTS (
      SELECT FROM managed_profile_contexts ctx JOIN auth_profile_campuses m ON m.profile_id=ctx.id
      WHERE ctx.root_id=p.id AND ctx.institution_id=p.institution_id AND m.is_active
        AND NOT (m.campus_id=ANY(${allowed})))`);
  }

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
      JOIN managed_profile_contexts ctx ON ctx.id=pr2.profile_id
      WHERE ctx.root_id=p.id AND ctx.institution_id=p.institution_id
        AND pr2.is_active = TRUE
        AND r2.role_code = $${params.length}
    )`);
  }
  if (campusId) {
    params.push(campusId);
    where.push(`EXISTS (
      SELECT 1
      FROM auth_profile_campuses apc2
      JOIN managed_profile_contexts ctx ON ctx.id=apc2.profile_id
      WHERE ctx.root_id=p.id AND ctx.institution_id=p.institution_id
        AND apc2.is_active = TRUE
        AND apc2.campus_id = $${params.length}::uuid
    )`);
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
       p.campus_id::text AS primary_campus_id,
       c.name AS primary_campus_name,
       p.campus_id::text AS campus_id,
       c.name AS campus_name,
       COALESCE(array_remove(array_agg(DISTINCT apc.campus_id::text ORDER BY apc.campus_id::text), NULL), ARRAY[]::TEXT[]) AS campus_ids,
       COALESCE(array_remove(array_agg(DISTINCT cscope.name ORDER BY cscope.name), NULL), ARRAY[]::TEXT[]) AS campus_names,
       COALESCE(array_remove(array_agg(DISTINCT r.role_code ORDER BY r.role_code), NULL), ARRAY[]::TEXT[]) AS role_codes,
       COALESCE(array_remove(array_agg(DISTINCT r.role_name ORDER BY r.role_name), NULL), ARRAY[]::TEXT[]) AS role_names
     FROM auth_profiles p
     JOIN auth_accounts a ON a.id = p.account_id
     LEFT JOIN campuses c ON c.id = p.campus_id
     JOIN managed_profile_contexts ctx ON ctx.root_id=p.id AND ctx.institution_id=p.institution_id AND ctx.account_id=p.account_id
     LEFT JOIN auth_profile_campuses apc
       ON apc.profile_id = ctx.id
      AND apc.is_active = TRUE
     LEFT JOIN campuses cscope
       ON cscope.id = apc.campus_id
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = ctx.id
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
      primaryCampusId: row.primary_campus_id ? String(row.primary_campus_id) : null,
      primaryCampusName: row.primary_campus_name ? String(row.primary_campus_name) : null,
      campusId: row.campus_id ? String(row.campus_id) : null,
      campusName: row.campus_name ? String(row.campus_name) : null,
      campusIds: Array.isArray(row.campus_ids) ? row.campus_ids.map((x: unknown) => String(x || '')).filter(Boolean) : [],
      campusNames: Array.isArray(row.campus_names) ? row.campus_names.map((x: unknown) => String(x || '')).filter(Boolean) : [],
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

  const actorRoleCodes = uniqueSorted((resolved.access.roleCodes || []).map((x) => normalizeRoleCode(String(x || ''))).filter(Boolean));
  const actorMaxRank = maxRoleManagementRank(actorRoleCodes);
  const requestedMaxRank = maxRoleManagementRank(roleCodes);
  if (!actorRoleCodes.includes('COMPANY_CEO') && requestedMaxRank >= actorMaxRank) {
    return { ok: false, error: 'Not allowed to assign peer or higher roles' };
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
  const effectiveCampusIds = Array.from(new Set((requestedCampusIds.length ? requestedCampusIds : (primaryCampusId ? [primaryCampusId] : []))));
  if(preferredPrimary&&!effectiveCampusIds.includes(preferredPrimary))return {ok:false,error:'Invalid primary campus'};
  const scope=resolved.access.campusScope;
  if(scope&&(!effectiveCampusIds.length||effectiveCampusIds.some(id=>!scope.includes(id))))
    return {ok:false,error:'Not allowed to manage users outside your campus scope'};

  const displayName = String(input.displayName || '').trim() || mobile;
  const defaultPassword = String(input.defaultPassword || '').trim();

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    let accountId = String(input.accountId || '').trim();
    const existing=await client.query(
      `SELECT id,mobile,is_active FROM auth_accounts
       WHERE CASE WHEN $1::uuid IS NULL THEN mobile=$2 ELSE id=$1 END FOR UPDATE`,
      [accountId||null,mobile]);
    if(accountId&&!existing.rowCount)throw Error('Not allowed to modify this account');
    if(existing.rowCount){
      const account=existing.rows[0];
      accountId=account.id;
      const profiles=await client.query(`SELECT p.id,p.institution_id,p.campus_id,
        ARRAY(SELECT m.campus_id FROM managed_profile_contexts ctx JOIN auth_profile_campuses m ON m.profile_id=ctx.id
          WHERE ctx.root_id=p.id AND ctx.institution_id=p.institution_id AND m.is_active) AS mapped
        FROM auth_profiles p WHERE p.account_id=$1 AND p.context_parent_id IS NULL FOR UPDATE`,[accountId]);
      const local=profiles.rows.filter((p:{institution_id:string})=>p.institution_id===resolved.institutionId);
      if(!resolved.access.isCompanyRole){
        if(accountId===resolved.access.accountId || local.length!==1)
          throw Error('Not allowed to modify this account');
        if(profiles.rows.length>1 && (defaultPassword||mobile!==account.mobile||
            (input.isActive!==undefined&&input.isActive!==account.is_active)))
          throw Error('Not allowed to modify a shared login');
        if(scope&&(!scope.includes(local[0].campus_id)||local[0].mapped.some((id:string)=>!scope.includes(id))))
          throw Error('Not allowed to modify users outside your campus scope');
      }
    }
    if (accountId) {
      if (defaultPassword) {
        await client.query(
          `UPDATE auth_accounts
           SET mobile = $2,
               password_hash = crypt($3, gen_salt('bf')),
               force_password_change = TRUE,
               force_password_change_set_at = NOW(),
               force_password_change_reason = 'INSTITUTION_SETUP_DEFAULT_PASSWORD',
               password_state = 'DEFAULT_ASSIGNED',
               password_changed_at = NULL,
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
        if(!defaultPassword)throw Error('Temporary password required for a new account');
        const inserted = await client.query(
          `INSERT INTO auth_accounts
            (mobile, password_hash, is_mobile_verified, is_active, force_password_change, force_password_change_set_at, force_password_change_reason, password_state, password_changed_at, created_at, updated_at)
           VALUES
            ($1, crypt($2, gen_salt('bf')), TRUE, COALESCE($3, TRUE), TRUE, NOW(), 'INSTITUTION_SETUP_DEFAULT_PASSWORD', 'DEFAULT_ASSIGNED', NULL, NOW(), NOW())
           RETURNING id::text AS id`,
          [mobile, defaultPassword, typeof input.isActive === 'boolean' ? input.isActive : null]
        );
        accountId = String(inserted.rows[0].id || '');
    }

    if (!accountId) throw Error('Unable to resolve account');

    const existingProfile = await client.query(
      `SELECT id::text AS id,campus_id,(SELECT role_id FROM auth_profile_roles ar WHERE ar.profile_id=auth_profiles.id
          AND ar.is_primary AND ar.is_active LIMIT 1) AS primary_role
       FROM auth_profiles
       WHERE account_id = $1::uuid
         AND institution_id = $2::uuid AND context_parent_id IS NULL
       ORDER BY created_at ASC
       LIMIT 1`,
      [accountId, resolved.institutionId]
    );

    let profileId = '';
    if (existingProfile.rowCount) {
      profileId = String(existingProfile.rows[0].id || '');

      if (!actorRoleCodes.includes('COMPANY_CEO')) {
        const currentRolesResult = await client.query(
          `SELECT DISTINCT r.role_code
           FROM auth_profile_roles pr
           JOIN roles r
             ON r.id = pr.role_id
            AND r.is_active = TRUE
           JOIN managed_profile_contexts ctx ON ctx.id=pr.profile_id
           WHERE ctx.root_id=$1 AND ctx.institution_id=$2
             AND pr.is_active = TRUE`,
          [profileId,resolved.institutionId]
        );
        const currentRoleCodes = uniqueSorted(
          currentRolesResult.rows.map((row: any) => normalizeRoleCode(String(row.role_code || ''))).filter(Boolean)
        );
        const targetMaxRank = maxRoleManagementRank(currentRoleCodes);
        if (targetMaxRank >= actorMaxRank) {
          throw Error('Not allowed to modify users with peer or higher roles');
        }
      }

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
      `UPDATE auth_profile_campuses
       SET is_active = FALSE,
           updated_at = NOW()
       WHERE profile_id = $1::uuid`,
      [profileId]
    );
    for (const campusId of effectiveCampusIds) {
      await client.query(
        `INSERT INTO auth_profile_campuses
          (profile_id, campus_id, is_active, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, TRUE, NOW(), NOW())
         ON CONFLICT (profile_id, campus_id)
         DO UPDATE SET
           is_active = TRUE,
           updated_at = NOW()`,
        [profileId, campusId]
      );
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
    const original=existingProfile.rows[0];
    const primary=roleRows.find(r=>r.id===original?.primary_role)?.role_code??roleCodes[0];
    if(original && original.primary_role!==roleRows.find(r=>r.role_code===primary)?.id){
      await client.query('UPDATE auth_sessions SET revoked_at=now() WHERE active_profile_id=$1 AND revoked_at IS NULL',[profileId]);
    }
    for (const roleRow of roleRows) {
      const isPrimary = normalizeRoleCode(roleRow.role_code) === primary;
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

    await client.query('SELECT split_profile_contexts($1)',[profileId]);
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
        campusIds: effectiveCampusIds
      }
    });

    await client.query('COMMIT');
    return { ok: true, accountId, profileId, institutionId: resolved.institutionId };
  } catch (error: any) {
    await client.query('ROLLBACK');
    const message=String(error?.message||'');
    return {ok:false,error:message.startsWith('Not allowed')||message.startsWith('Temporary password required')
      ?message:'Failed to upsert user'};
  } finally {
    client.release();
  }
}
