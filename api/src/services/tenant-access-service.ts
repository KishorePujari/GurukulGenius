import { attendanceBlocked, attendanceFeatures, effectiveFlag, featureEnabled, hrBlocked, hrFeatures, type HrFeature, type AttendanceFeature } from './feature-policy.js';
import { db } from '../db.js';
import { sharedBinding } from './feature-policy.js';
import { getAuthContext } from './auth-service.js';
import {AsyncLocalStorage} from 'node:async_hooks';
import {verifyWorkspaceDevice} from '../repositories/offline-data.js';

const COMPANY_ROLE_CODES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
const INSTITUTION_ADMIN_ROLE_CODES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);

export type TenantAccessProfile = {
  disabledFeatures: Set<string>;
  accountId: string;
  profileId: string;
  tenantId: string;
  campusId: string | null;
  allowedCampusIds: string[];
  roleCode: string;
  roleCodes: string[];
  permissions: string[];
  isCompanyRole: boolean;
  isInstitutionAdminRole: boolean;
};

type ScopedInstitutionResult =
  | { ok: true; institutionId: string; usedOverride: boolean }
  | { ok: false; error: string };

type RoleConfigRow = {
  role_code: string;
  role_name: string;
  role_scope: string;
  permission_code: string | null;
};

type AccountOverrideRow = {
  permission_code: string;
  effect: 'ALLOW' | 'REVOKE';
  reason: string | null;
  valid_from: string | null;
  valid_until: string | null;
};

type RawFeatureFlagRow = {
  feature_code: string;
  scope_type: 'PRODUCT' | 'INSTITUTION' | 'CAMPUS';
  scope_ref_id: string | null;
  is_enabled: boolean;
  allow_override?: boolean;
  config_json: Record<string, unknown> | null;
};

type RawAccess = {
  disabledFeatures: Set<string>;
  roleCodes: string[];
  permissions: string[];
};

async function fetchAllowedCampusIdsForAccess(input: {
  setupAdmin?: boolean;
  profileId: string;
  institutionId: string;
  campusId?: string | null;
  isCompanyRole: boolean;
  isInstitutionAdminRole: boolean;
}): Promise<string[]> {
  const institutionId = String(input.institutionId || '').trim();
  if (!institutionId) return [];

  if (input.isCompanyRole || input.isInstitutionAdminRole) {
    const allCampuses = await db.query(
      `SELECT id::text AS id
       FROM campuses
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY name ASC`,
      [institutionId]
    );
    return uniqueSorted((allCampuses.rows as Array<{ id?: string }>).map((r) => String(r.id || '').trim()).filter(Boolean));
  }

  const mapped = await db.query(
    `SELECT DISTINCT apc.campus_id::text AS id
     FROM auth_profile_campuses apc
     JOIN campuses c
       ON c.id = apc.campus_id
      AND c.is_active = TRUE
      AND (c.setup_stage='LIVE' OR $4::boolean)
     WHERE apc.profile_id = $1::uuid
       AND apc.is_active = TRUE
       AND c.institution_id = $2::uuid
     UNION
     SELECT c.id::text FROM campuses c
     WHERE c.id=$3::uuid AND c.institution_id=$2 AND c.is_active
       AND (c.setup_stage='LIVE' OR $4::boolean)
       AND NOT EXISTS (SELECT FROM auth_profile_campuses WHERE profile_id=$1)`,
    [input.profileId, institutionId,input.campusId||null,!!input.setupAdmin]
  );
  const mappedIds = uniqueSorted((mapped.rows as Array<{ id?: string }>).map((r) => String(r.id || '').trim()).filter(Boolean));
  return mappedIds;
}

type SchemaFlags = {
  checked: boolean;
  hasInstitutionRolePermissions: boolean;
  hasOverrideInstitutionColumn: boolean;
  hasProductCapabilities: boolean;
  hasCapabilityPermissionMap: boolean;
};

const schemaFlags: SchemaFlags = {
  checked: false,
  hasInstitutionRolePermissions: false,
  hasOverrideInstitutionColumn: false,
  hasProductCapabilities: false,
  hasCapabilityPermissionMap: false
};

export function normalizeRoleCode(roleCode?: string): string {
  return String(roleCode || '').trim().toUpperCase();
}

function normalizePermissionCode(permissionCode?: string): string {
  return String(permissionCode || '').trim().toLowerCase();
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

async function ensureSchemaFlags(): Promise<void> {
  if (schemaFlags.checked) return;

  const result = await db.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND (
         table_name IN ('rbac_institution_role_permissions', 'product_capabilities', 'capability_permission_map')
         OR (table_name = 'auth_account_permission_overrides' AND column_name = 'institution_id')
       )`
  );

  for (const row of result.rows as Array<{ table_name?: string; column_name?: string }>) {
    const tableName = String(row.table_name || '');
    const columnName = String(row.column_name || '');
    if (tableName === 'rbac_institution_role_permissions') {
      schemaFlags.hasInstitutionRolePermissions = true;
    }
    if (tableName === 'product_capabilities') {
      schemaFlags.hasProductCapabilities = true;
    }
    if (tableName === 'capability_permission_map') {
      schemaFlags.hasCapabilityPermissionMap = true;
    }
    if (tableName === 'auth_account_permission_overrides' && columnName === 'institution_id') {
      schemaFlags.hasOverrideInstitutionColumn = true;
    }
  }

  schemaFlags.checked = true;
}

async function fetchRoleCodesForProfile(profileId:string,accountId:string,actorTenant:string): Promise<string[]> {
  const result = await db.query(
    `SELECT DISTINCT r.role_code
     FROM auth_profile_roles pr
     JOIN auth_profiles p ON p.id=pr.profile_id AND p.is_active AND p.account_id=$2 AND p.institution_id=$3
     JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
     JOIN institutions i ON i.id=p.institution_id AND i.is_active
     JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE pr.profile_id = $1::uuid
       AND pr.is_active = TRUE`,
    [profileId,accountId,actorTenant]
  );
  return uniqueSorted(
    result.rows.map((row: any) => normalizeRoleCode(String(row.role_code || ''))).filter(Boolean)
  );
}

async function fetchPermissionsForProfile(profileId: string): Promise<string[]> {
  const result = await db.query(
    `SELECT DISTINCT p.permission_code
     FROM auth_profile_roles pr
     JOIN roles r ON r.id = pr.role_id AND r.is_active
     JOIN rbac_role_permissions rp
       ON rp.role_id = pr.role_id
      AND rp.is_active = TRUE
     JOIN rbac_permissions p
       ON p.id = rp.permission_id
      AND p.is_active = TRUE
     WHERE pr.profile_id = $1::uuid
       AND pr.is_active = TRUE`,
    [profileId]
  );
  return uniqueSorted(
    result.rows.map((row: any) => normalizePermissionCode(String(row.permission_code || ''))).filter(Boolean)
  );
}

async function fetchInstitutionRolePermissionOverrides(input: {
  profileId: string;
  institutionId: string;
}): Promise<Array<{ permissionCode: string; isAllowed: boolean }>> {
  await ensureSchemaFlags();
  if (!schemaFlags.hasInstitutionRolePermissions) return [];

  const institutionId = String(input.institutionId || '').trim();
  if (!institutionId) return [];

  const result = await db.query(
    `SELECT DISTINCT p.permission_code, irp.is_allowed
     FROM auth_profile_roles pr
     JOIN roles r ON r.id = pr.role_id AND r.is_active
     JOIN rbac_institution_role_permissions irp
       ON irp.role_id = pr.role_id
      AND irp.is_active = TRUE
      AND irp.institution_id = $2::uuid
     JOIN rbac_permissions p
       ON p.id = irp.permission_id
      AND p.is_active = TRUE
     WHERE pr.profile_id = $1::uuid
       AND pr.is_active = TRUE`,
    [input.profileId, institutionId]
  );

  return result.rows
    .map((row: any) => ({
      permissionCode: normalizePermissionCode(String(row.permission_code || '')),
      isAllowed: Boolean(row.is_allowed)
    }))
    .filter((row: { permissionCode: string }) => row.permissionCode);
}

export function applyInstitutionRoleOverrides(
  basePermissions: Set<string>,
  deniedPermissions: Set<string>,
  overrides: Array<{ permissionCode: string; isAllowed: boolean }>
): Set<string> {
  const out = new Set(basePermissions);
  overrides.forEach((row) => {
    if (row.isAllowed) {
      if (!deniedPermissions.has(row.permissionCode)) out.add(row.permissionCode);
      return;
    }
    out.delete(row.permissionCode);
    deniedPermissions.add(row.permissionCode);
  });
  return out;
}

async function fetchPermissionOverrides(input: {
  accountId: string;
  institutionId: string;
}): Promise<Array<{ permissionCode: string; effect: 'ALLOW' | 'REVOKE' }>> {
  await ensureSchemaFlags();

  const accountId = String(input.accountId || '').trim();
  const institutionId = String(input.institutionId || '').trim();
  if (!accountId) return [];

  const query = schemaFlags.hasOverrideInstitutionColumn
    ? `SELECT p.permission_code, UPPER(o.effect) AS effect
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
         AND (o.institution_id IS NULL OR o.institution_id = NULLIF($2, '')::uuid)
         AND (o.valid_from IS NULL OR o.valid_from <= NOW())
         AND (o.valid_until IS NULL OR o.valid_until >= NOW())`
    : `SELECT p.permission_code, UPPER(o.effect) AS effect
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
         AND (o.valid_from IS NULL OR o.valid_from <= NOW())
         AND (o.valid_until IS NULL OR o.valid_until >= NOW())`;

  const result = await db.query(
    query,
    schemaFlags.hasOverrideInstitutionColumn ? [accountId, institutionId] : [accountId]
  );
  return result.rows
    .map((row: any) => ({
      permissionCode: normalizePermissionCode(String(row.permission_code || '')),
      effect: String(row.effect || 'ALLOW') === 'REVOKE' ? 'REVOKE' : 'ALLOW'
    }))
    .filter((row: { permissionCode: string }) => row.permissionCode);
}

export function applyPermissionOverrides(
  basePermissions: Set<string>,
  deniedPermissions: Set<string>,
  overrides: Array<{ permissionCode: string; effect: 'ALLOW' | 'REVOKE' }>
): Set<string> {
  const out = new Set(basePermissions);
  overrides.forEach((row) => {
    if (row.effect === 'REVOKE') {
      out.delete(row.permissionCode);
      deniedPermissions.add(row.permissionCode);
      return;
    }
    if (!deniedPermissions.has(row.permissionCode)) out.add(row.permissionCode);
  });
  return out;
}

async function fetchFeatureDisabledPermissions(input: {
  disabledFeatures: Set<string>;
  hrScope?: readonly HrFeature[];
  institutionId: string;
  campusId?: string | null;
  attendanceScope?: readonly AttendanceFeature[];
}): Promise<Set<string>> {
  await ensureSchemaFlags();
  if (!schemaFlags.hasProductCapabilities) return new Set<string>();

  const institutionId = String(input.institutionId || '').trim();
  const campusId = String(input.campusId || '').trim();
  if (!institutionId) return new Set<string>();

  const capabilityRows = (
    await db.query(
      `SELECT
         c.feature_code,
         l.feature_plan,
         i.core_defaults,
         CASE WHEN i.core_defaults OR l.feature_plan IS NOT NULL
           THEN school_plan_allows(i.id,c.feature_code) ELSE true END AS plan_enabled,
         COALESCE(c.module_code, 'GENERAL') AS module_code,
         c.allow_institution_override,
         (
           SELECT ff.is_enabled
           FROM feature_flags ff
           WHERE ff.feature_code = c.feature_code
             AND ff.scope_type = 'PRODUCT'
             AND ff.scope_ref_id IS NULL
           ORDER BY ff.updated_at DESC
           LIMIT 1
         ) AS product_enabled,
         (
           SELECT ff.is_enabled
           FROM feature_flags ff
           WHERE ff.feature_code = c.feature_code
             AND ff.scope_type = 'CAMPUS'
             AND ff.scope_ref_id = NULLIF($2, '')::uuid
           ORDER BY ff.updated_at DESC
           LIMIT 1
         ) AS campus_enabled,
         (
           SELECT ff.is_enabled
           FROM feature_flags ff
           WHERE ff.feature_code = c.feature_code
             AND ff.scope_type = 'INSTITUTION'
             AND ff.scope_ref_id = $1::uuid
           ORDER BY ff.updated_at DESC
           LIMIT 1
         ) AS institution_enabled
       FROM product_capabilities c
       LEFT JOIN institution_licenses l ON l.institution_id=$1::uuid
       JOIN institutions i ON i.id=$1::uuid
       WHERE c.is_active = TRUE OR l.feature_plan IS NOT NULL OR i.core_defaults`,
      [institutionId, campusId]
    )
  ).rows as Array<{
    feature_code?: string;
    feature_plan: string | null;
    core_defaults:boolean;
    plan_enabled: boolean;
    module_code?: string;
    allow_institution_override?: boolean;
    product_enabled?: boolean | null;
    campus_enabled?: boolean | null;
    institution_enabled?: boolean | null;
  }>;

  const disabledCapabilityCodes = input.disabledFeatures;
  capabilityRows.forEach((row) => {
    const featureCode = String(row.feature_code || '').trim().toUpperCase();
    if (!featureCode) return;
    if (!row.plan_enabled || !featureEnabled(row.product_enabled, row.institution_enabled, row.campus_enabled,
      row.allow_institution_override ?? true)) disabledCapabilityCodes.add(featureCode);
  });
  if (!disabledCapabilityCodes.size) return new Set<string>();

  const explicitMap = new Map<string, Set<string>>();
  if (schemaFlags.hasCapabilityPermissionMap) {
    const rows = (
      await db.query(
        `SELECT c.feature_code, p.permission_code
         FROM capability_permission_map m
         JOIN product_capabilities c ON c.id = m.capability_id
         JOIN rbac_permissions p ON p.id = m.permission_id AND p.is_active = TRUE
         WHERE m.is_active = TRUE`
      )
    ).rows as Array<{ feature_code?: string; permission_code?: string }>;
    rows.forEach((row) => {
      const code = String(row.feature_code || '').trim().toUpperCase();
      const permissionCode = normalizePermissionCode(row.permission_code);
      if (!code || !permissionCode) return;
      const bucket = explicitMap.get(code) || new Set<string>();
      bucket.add(permissionCode);
      explicitMap.set(code, bucket);
    });
  }

  const out = new Set<string>();
  // Staff and student setup share capabilities with later releases.
  if (capabilityRows.some(row=>row.core_defaults||row.feature_plan==='PILOT_MVP_V1')) {
    for (const code of ['students.promote','certificates.manage','staff.attendance.manage']) out.add(code);
  }
  const blockAttendance = attendanceBlocked(disabledCapabilityCodes, input.attendanceScope ?? attendanceFeatures);
  if (input.hrScope && hrBlocked(disabledCapabilityCodes, input.hrScope)) {
    out.add('hr.view');
    out.add('hr.manage');
  }
  if (blockAttendance) {
    out.add('attendance.view');
    out.add('attendance.manage');
  }
  disabledCapabilityCodes.forEach((featureCode) => {
    const explicit = explicitMap.get(featureCode);
    if (explicit?.size) {
      explicit.forEach((permissionCode) => {
        if (sharedBinding(featureCode, permissionCode)) return;
        if (input.hrScope && hrFeatures.some(code => code === featureCode) &&
            ['hr.view', 'hr.manage'].includes(permissionCode)) return;
        if (attendanceFeatures.some(code => code === featureCode) &&
            ['attendance.view', 'attendance.manage'].includes(permissionCode)) return;
        out.add(permissionCode);
      });
    }
  });
  return out;
}

async function fetchRawAccess(input: { accountId: string; profileId: string; institutionId: string; actorTenant?:string; campusId?: string | null; attendanceScope?: readonly AttendanceFeature[]; hrScope?: readonly HrFeature[] }): Promise<RawAccess> {
  const [roleCodes, rolePermissions, roleOverrides, overrides] = await Promise.all([
    fetchRoleCodesForProfile(input.profileId,input.accountId,input.actorTenant??input.institutionId),
    fetchPermissionsForProfile(input.profileId),
    fetchInstitutionRolePermissionOverrides({
      profileId: input.profileId,
      institutionId: input.institutionId
    }),
    fetchPermissionOverrides({
      accountId: input.accountId,
      institutionId: input.institutionId
    })
  ]);
  const deniedPermissions = new Set<string>();
  const permissionSet = applyPermissionOverrides(
    applyInstitutionRoleOverrides(new Set(rolePermissions), deniedPermissions, roleOverrides),
    deniedPermissions,
    overrides
  );

  const disabledFeatures = new Set<string>();
  const disabledByCapability = await fetchFeatureDisabledPermissions({
    disabledFeatures,
    hrScope: input.hrScope,
    attendanceScope: input.attendanceScope,
    institutionId: input.institutionId,
    campusId: input.campusId || null
  });
  disabledByCapability.forEach((permissionCode) => {
    permissionSet.delete(permissionCode);
    deniedPermissions.add(permissionCode);
  });
  const permissions = uniqueSorted(Array.from(permissionSet));

  return {
    disabledFeatures,
    roleCodes,
    permissions
  };
}

export function hasAnyPermission(permissionList: string[] | Set<string>, required: string[]): boolean {
  const current = permissionList instanceof Set ? permissionList : new Set(permissionList.map((p) => normalizePermissionCode(p)));
  return required.some((code) => current.has(normalizePermissionCode(code)));
}

export function canAccessInstitution(access: TenantAccessProfile, targetInstitutionId?: string): boolean {
  const target = String(targetInstitutionId || '').trim();
  if (!target) return true;
  if (access.isCompanyRole) return true;
  return access.tenantId === target;
}

async function writeTenantScopeAudit(input: {
  access: TenantAccessProfile;
  eventCode: string;
  eventStatus?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  payload?: Record<string, unknown>;
}): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs
      (tenant_institution_id, actor_account_id, actor_profile_id, event_code, event_status, module_code, payload_json, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'TENANT_SCOPE', $6::jsonb, NOW())`,
    [
      String(input.access.tenantId || '').trim() || null,
      String(input.access.accountId || '').trim() || null,
      String(input.access.profileId || '').trim() || null,
      String(input.eventCode || 'TENANT_SCOPE_OVERRIDE'),
      input.eventStatus || 'SUCCESS',
      JSON.stringify(input.payload || {})
    ]
  );
}

export async function resolveScopedInstitution(input: {
  access: TenantAccessProfile;
  requestedInstitutionId?: string;
  allowCompanyOverride?: boolean;
  auditEventCode?: string;
  auditPayload?: Record<string, unknown>;
}): Promise<ScopedInstitutionResult> {
  const requestedInstitutionId = String(input.requestedInstitutionId || '').trim();
  const actorInstitutionId = String(input.access.tenantId || '').trim();
  if (!requestedInstitutionId || requestedInstitutionId === actorInstitutionId) {
    return { ok: true, institutionId: actorInstitutionId, usedOverride: false };
  }
  if (!input.allowCompanyOverride) {
    return { ok: true, institutionId: actorInstitutionId, usedOverride: false };
  }
  if (!input.access.isCompanyRole) {
    return { ok: false, error: 'Not authorized for institution' };
  }

  await writeTenantScopeAudit({
    access: input.access,
    eventCode: String(input.auditEventCode || 'TENANT_SCOPE_OVERRIDE'),
    payload: {
      requestedInstitutionId,
      actorInstitutionId,
      ...((input.auditPayload || {}) as Record<string, unknown>)
    }
  });

  return { ok: true, institutionId: requestedInstitutionId, usedOverride: true };
}

export function requestedScope(input: { token: string; institutionId?: string | null; campusId?: string | null }) {
  return { targetInstitutionId: input.institutionId || undefined, targetCampusId: input.campusId || undefined };
}

type AccessRequest = {
  linkedStudentCampus?: (actor:TenantAccessProfile,campusId:string)=>Promise<boolean>;
  hrScope?: readonly HrFeature[];
  token: string;
  targetInstitutionId?: string;
  targetCampusId?: string;
  attendanceScope?: readonly AttendanceFeature[];
};
// Only the validated offline operation gets a different actor. Never switch the live session.
type Binding={profileId:string;institutionId:string};
const acting=new AsyncLocalStorage<{token:string;owner:Binding;account:string;target:Binding & {role:string;campusId:string}}>();
export async function runSchoolOperation<T>(token:string,owner:Binding,target:Binding & {role:string;campusId:string},fn:()=>Promise<T>){
  const ctx=await getAuthContext({token});
  if(acting.getStore()||!ctx.ok||ctx.requiresPasswordChange||ctx.activeProfile?.profileId!==owner.profileId||
    ctx.activeProfile.tenantId!==owner.institutionId||COMPANY_ROLE_CODES.has(ctx.activeProfile.roleCode)||
    COMPANY_ROLE_CODES.has(target.role)||!ctx.profiles.some(p=>p.profileId===target.profileId&&p.tenantId===target.institutionId&&
      p.roleCode===target.role&&(!p.campusId||p.campusId===target.campusId)))return null;
  for(const p of [owner,target]){
    if(await verifyWorkspaceDevice(db,token,ctx.accountId,p.institutionId,p.profileId)!==true)return null;
  }
  return acting.run({token,owner,target,account:ctx.accountId},fn);
}

export async function resolveTenantAccessFromToken(input: AccessRequest,tripUpload?:import('../repositories/transport.js').TripScope) {
  const token = String(input.token || '').trim();
  const context=await getAuthContext({token},tripUpload);
  const binding=acting.getStore();
  if(!binding)return resolveContextAccess(input,context);
  const {owner,target,account}=binding;
  const denied={ok:false as const,error:'Workspace access changed'};
  if(token!==binding.token||!context.ok||context.accountId!==account||context.activeProfile?.profileId!==owner.profileId||
     context.activeProfile.tenantId!==owner.institutionId||input.targetCampusId&&input.targetCampusId!==target.campusId)return denied;
  const profile=context.profiles.find(p=>p.profileId===target.profileId&&p.tenantId===target.institutionId&&
    p.roleCode===target.role&&(!p.campusId||p.campusId===target.campusId));
  if(!profile)return denied;
  return resolveContextAccess({...input,targetCampusId:target.campusId},{...context,activeProfile:profile});
}

// Resolve identity and permissions from one session read, never across requests.
export async function authenticatedAccess(input:AccessRequest){
  const ctx=await getAuthContext({token:input.token});
  if(!ctx.ok)return ctx;
  if(!ctx.activeProfile)return {ok:false as const,error:'No active profile found'};
  const resolved=await resolveContextAccess(input,ctx);
  if(!resolved.ok)return resolved;
  return {...resolved,activeProfile:ctx.activeProfile};
}

async function resolveContextAccess(input:AccessRequest,ctx:Awaited<ReturnType<typeof getAuthContext>>):
  Promise<{ ok: true; access: TenantAccessProfile } | { ok: false; error: string }> {
  if (!ctx.ok || !ctx.activeProfile) {
    return { ok: false, error: ctx.ok ? 'No active profile found' : ctx.error };
  }
  if (ctx.requiresPasswordChange) {
    return { ok: false, error: 'PASSWORD_CHANGE_REQUIRED' };
  }
  return resolveProfileAccess(input,{accountId:ctx.accountId,activeProfile:ctx.activeProfile});
}

// Scheduled reporting rehydrates an active profile from the database, never a stored login token.
export async function resolveProfileAccess(input:Omit<AccessRequest,'token'>,ctx:{
  accountId:string;activeProfile:{profileId:string;roleCode:string;tenantId:string;campusId:string|null}
}):Promise<{ok:true;access:TenantAccessProfile}|{ok:false;error:string}> {
  const roleCode = normalizeRoleCode(ctx.activeProfile.roleCode);
  const targetInstitutionId = String(input.targetInstitutionId || '').trim();
  const actorTenantId = String(ctx.activeProfile.tenantId || '').trim();
  const profileId = String(ctx.activeProfile.profileId || '').trim();

  const { roleCodes: roleCodesFromDb, permissions, disabledFeatures } = await fetchRawAccess({
    hrScope: input.hrScope,
    attendanceScope: input.attendanceScope,
    accountId: ctx.accountId,
    profileId,
    institutionId: actorTenantId,
    campusId: ctx.activeProfile.campusId
  });
  const roleCodes = roleCodesFromDb;
  if(roleCodes.length!==1||roleCodes[0]!==roleCode)return {ok:false,error:'Active profile role unavailable'};
  // Secondary grants must not elevate the active school profile to platform access.
  const isCompanyRole = COMPANY_ROLE_CODES.has(roleCode);
  const isInstitutionAdminRole = roleCodes.some((code) => INSTITUTION_ADMIN_ROLE_CODES.has(code));
  const allowedCampusIds = await fetchAllowedCampusIdsForAccess({
    setupAdmin: roleCode==='CAMPUS_ADMIN',
    profileId,
    institutionId: actorTenantId,
    campusId: ctx.activeProfile.campusId,
    isCompanyRole,
    isInstitutionAdminRole: roleCode==='SUPER_ADMIN' || roleCode==='CHAIRMAN_FOUNDER'
  });

  const access: TenantAccessProfile = {
    disabledFeatures,
    accountId: String(ctx.accountId),
    profileId,
    tenantId: actorTenantId,
    campusId: ctx.activeProfile.campusId,
    allowedCampusIds,
    roleCode,
    roleCodes,
    permissions,
    isCompanyRole,
    isInstitutionAdminRole
  };

  if (targetInstitutionId && !canAccessInstitution(access, targetInstitutionId)) {
    return { ok: false, error: 'Not authorized for institution' };
  }

  const institutionId = targetInstitutionId || actorTenantId;
  const campusId = input.targetCampusId?.trim() || (institutionId === actorTenantId ? access.campusId : null);
  if(campusId && campusId===access.campusId && institutionId===actorTenantId && !allowedCampusIds.includes(campusId))
    return {ok:false,error:'Not authorized for campus'};
  if (institutionId !== actorTenantId || campusId !== access.campusId) {
    if (institutionId !== actorTenantId) {
      access.allowedCampusIds = await fetchAllowedCampusIdsForAccess({
        profileId, institutionId, isCompanyRole, isInstitutionAdminRole
      });
    }
    if (campusId && !access.allowedCampusIds.includes(campusId) &&
        !(institutionId===actorTenantId && ['PARENT','STUDENT'].includes(access.roleCode) &&
          await input.linkedStudentCampus?.(access,campusId))) {
      return { ok: false, error: 'Not authorized for campus' };
    }
    const scoped = await fetchRawAccess({ accountId: access.accountId, profileId, institutionId, actorTenant:actorTenantId, campusId, attendanceScope: input.attendanceScope, hrScope: input.hrScope });
    if(scoped.roleCodes.join()!==roleCodes.join())return {ok:false,error:'Profile roles changed'};
    access.permissions = scoped.permissions;
    access.disabledFeatures = scoped.disabledFeatures;
  }

  // Secondary roles and school overrides must not turn a campus session into a school administrator.
  if (roleCode === 'CAMPUS_ADMIN') {
    access.permissions = access.permissions.filter(code => !schoolOnlyPermissions.has(code));
  }
  return { ok: true, access };
}

const schoolOnlyPermissions = new Set([
  'masters.manage','campus.manage','institution.manage','notifications.policy.institution.manage',
  'access_control.manage','rbac.manage','functionality.override','class_roles.institution.manage',
  'courses.manage','subjects.manage','fees.plan.manage'
]);

export async function assertTenantPermission(input: {
  token: string;
  targetCampusId?:string;
  anyOf: string[];
  targetInstitutionId?: string;
  errorMessage?: string;
}): Promise<{ ok: true; access: TenantAccessProfile } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.targetInstitutionId, targetCampusId:input.targetCampusId });
  if (!resolved.ok) return resolved;

  const requestedInstitutionId = String(input.targetInstitutionId || '').trim();
  if (requestedInstitutionId) {
    const scoped = await resolveScopedInstitution({
      access: resolved.access,
      requestedInstitutionId,
      allowCompanyOverride: true,
      auditEventCode: 'TENANT_SCOPE_ASSERT_PERMISSION'
    });
    if (!scoped.ok) return { ok: false, error: scoped.error };
  }

  if (!hasAnyPermission(resolved.access.permissions, input.anyOf || [])) {
    return { ok: false, error: input.errorMessage || 'Not authorized' };
  }
  return resolved;
}

export async function resolveFeatureFlag(input: {
  featureCode: string;
  institutionId?: string;
  campusId?: string | null;
}): Promise<{ isEnabled: boolean; source: 'CAMPUS' | 'INSTITUTION' | 'PRODUCT' | 'NONE' }> {
  const featureCode = String(input.featureCode || '').trim();
  if (!featureCode) return { isEnabled: false, source: 'NONE' };

  const institutionId = String(input.institutionId || '').trim();
  const campusId = String(input.campusId || '').trim();
  const result = await db.query(
    `SELECT scope_type, scope_ref_id::text AS scope_ref_id,
       is_enabled AND school_plan_allows(NULLIF($2, '')::uuid,$1) AS is_enabled
     FROM feature_flags
     WHERE feature_code = $1
       AND (
         (scope_type = 'PRODUCT' AND scope_ref_id IS NULL)
         OR (scope_type = 'INSTITUTION' AND scope_ref_id = NULLIF($2, '')::uuid)
         OR (scope_type = 'CAMPUS' AND scope_ref_id = NULLIF($3, '')::uuid)
       )
     ORDER BY updated_at DESC`,
    [featureCode, institutionId, campusId]
  );

  const selected = effectiveFlag(result.rows as RawFeatureFlagRow[]);
  if (selected) return { isEnabled: selected.is_enabled, source: selected.scope_type };
  return { isEnabled: false, source: 'NONE' };
}

export async function shellBootstrap(token:string) {
  const context=await getAuthContext({token});
  if (!context.ok || context.requiresPasswordChange) return context;
  const resolved=await resolveContextAccess({token,hrScope:hrFeatures},context);
  if (!resolved.ok) return resolved;
  const out=await accessSnapshot(resolved.access,true);
  if (!out.ok) return out;
  const {profileId,tenantId,effectivePermissions,effectiveFeatureFlags}=out.snapshot;
  return {...context,snapshot:{profileId,tenantId,effectivePermissions,
    effectiveFeatureFlags:effectiveFeatureFlags.map(({featureCode,isEnabled})=>({featureCode,isEnabled}))}};
}

export async function getEffectiveAccessSnapshot(input:{token:string}) {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, hrScope: hrFeatures });
  if (!resolved.ok) return resolved;
  return accessSnapshot(resolved.access,false);
}

async function accessSnapshot(access:TenantAccessProfile,compact:boolean): Promise<
  | {
    ok: true;
    snapshot: {
      accountId: string;
      profileId: string;
      tenantId: string;
      campusId: string | null;
      allowedCampusIds: string[];
      roleCode: string;
      roleCodes: string[];
      isCompanyRole: boolean;
      isInstitutionAdminRole: boolean;
      roleConfig: Array<{
        roleCode: string;
        roleName: string;
        roleScope: string;
        permissions: string[];
      }>;
      effectivePermissions: string[];
      accountPermissionOverrides: Array<{
        permissionCode: string;
        effect: 'ALLOW' | 'REVOKE';
        reason: string | null;
        validFrom: string | null;
        validUntil: string | null;
      }>;
      effectiveFeatureFlags: Array<{
        featureCode: string;
        isEnabled: boolean;
        source: 'CAMPUS' | 'INSTITUTION' | 'PRODUCT';
        config: Record<string, unknown>;
      }>;
      generatedAt: string;
    };
  }
  | { ok: false; error: string }
> {
  const [roleConfigResult, overrideResult, featureResult] = await Promise.all([
    compact ? {rows:[]} : db.query(
      `SELECT
         r.role_code,
         r.role_name,
         r.role_scope,
         p.permission_code
       FROM auth_profile_roles pr
       JOIN roles r
         ON r.id = pr.role_id
        AND r.is_active = TRUE
       LEFT JOIN rbac_role_permissions rp
         ON rp.role_id = r.id
        AND rp.is_active = TRUE
       LEFT JOIN rbac_permissions p
         ON p.id = rp.permission_id
        AND p.is_active = TRUE
       WHERE pr.profile_id = $1::uuid
         AND pr.is_active = TRUE
       ORDER BY r.role_code ASC, p.permission_code ASC`,
      [access.profileId]
    ),
    compact ? {rows:[]} : db.query(
      `SELECT
         p.permission_code,
         UPPER(o.effect) AS effect,
         o.reason,
         CASE WHEN o.valid_from IS NULL THEN NULL ELSE to_char(o.valid_from, 'YYYY-MM-DD\"T\"HH24:MI:SSOF') END AS valid_from,
         CASE WHEN o.valid_until IS NULL THEN NULL ELSE to_char(o.valid_until, 'YYYY-MM-DD\"T\"HH24:MI:SSOF') END AS valid_until
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
         AND (o.valid_from IS NULL OR o.valid_from <= NOW())
         AND (o.valid_until IS NULL OR o.valid_until >= NOW())
         ${schemaFlags.hasOverrideInstitutionColumn ? 'AND (o.institution_id IS NULL OR o.institution_id = $2::uuid)' : ''}
       ORDER BY p.permission_code ASC`,
      schemaFlags.hasOverrideInstitutionColumn ? [access.accountId, access.tenantId] : [access.accountId]
    ),
    db.query(
      `SELECT
         feature_code,
         scope_type,
         scope_ref_id::text AS scope_ref_id,
         is_enabled,
         ${compact ? 'NULL' : 'config_json'} AS config_json,
         ${schemaFlags.hasProductCapabilities ? `(SELECT c.allow_institution_override FROM product_capabilities c WHERE c.feature_code = feature_flags.feature_code AND c.is_active LIMIT 1)` : 'TRUE'} AS allow_override
       FROM feature_flags
       WHERE (scope_type = 'PRODUCT' AND scope_ref_id IS NULL)
          OR (scope_type = 'INSTITUTION' AND scope_ref_id = $1::uuid)
          OR (scope_type = 'CAMPUS' AND scope_ref_id = $2::uuid)
       ORDER BY updated_at DESC`,
      [access.tenantId, access.campusId]
    )
  ]);

  const roleConfigMap = new Map<string, { roleCode: string; roleName: string; roleScope: string; permissions: Set<string> }>();
  (roleConfigResult.rows as RoleConfigRow[]).forEach((row) => {
    const roleCode = normalizeRoleCode(row.role_code);
    if (!roleCode) return;
    if (!roleConfigMap.has(roleCode)) {
      roleConfigMap.set(roleCode, {
        roleCode,
        roleName: String(row.role_name || roleCode),
        roleScope: String(row.role_scope || ''),
        permissions: new Set<string>()
      });
    }
    const permissionCode = normalizePermissionCode(row.permission_code || '');
    if (permissionCode) roleConfigMap.get(roleCode)?.permissions.add(permissionCode);
  });

  const roleConfig = Array.from(roleConfigMap.values()).map((item) => ({
    roleCode: item.roleCode,
    roleName: item.roleName,
    roleScope: item.roleScope,
    permissions: Array.from(item.permissions).sort((a, b) => a.localeCompare(b))
  }));

  const accountPermissionOverrides = (overrideResult.rows as AccountOverrideRow[]).map((row) => ({
    permissionCode: normalizePermissionCode(row.permission_code),
    effect: (String(row.effect || 'ALLOW') === 'REVOKE' ? 'REVOKE' : 'ALLOW') as 'ALLOW' | 'REVOKE',
    reason: row.reason || null,
    validFrom: row.valid_from || null,
    validUntil: row.valid_until || null
  }));

  const featureRows = featureResult.rows as RawFeatureFlagRow[];
  const effectiveFeatureMap = new Map<string, { featureCode: string; isEnabled: boolean; source: 'CAMPUS' | 'INSTITUTION' | 'PRODUCT'; config: Record<string, unknown> }>();
  const grouped = new Map<string, RawFeatureFlagRow[]>();
  for (const row of featureRows) {
    const rows = grouped.get(row.feature_code) || [];
    rows.push(row);
    grouped.set(row.feature_code, rows);
  }
  for (const [featureCode, rows] of grouped) {
    const selected = effectiveFlag(rows, rows[0].allow_override ?? true);
    if (selected) effectiveFeatureMap.set(featureCode, {
      featureCode, source: selected.scope_type, isEnabled: selected.is_enabled, config: selected.config_json || {}
    });
  }

  // Publish the same denials used by handlers, including missing plan mappings.
  const flagNames=new Map(Array.from(effectiveFeatureMap.keys(),key=>[key.toUpperCase(),key]));
  for (const code of access.disabledFeatures) {
    const existing=flagNames.get(code);
    if(existing && !effectiveFeatureMap.get(existing)?.isEnabled)continue;
    const featureCode=existing??code;
    effectiveFeatureMap.set(featureCode,{featureCode,isEnabled:false,source:'INSTITUTION',config:{}});
  }
  return {
    ok: true,
    snapshot: {
      accountId: access.accountId,
      profileId: access.profileId,
      tenantId: access.tenantId,
      campusId: access.campusId,
      allowedCampusIds: access.allowedCampusIds,
      roleCode: access.roleCode,
      roleCodes: access.roleCodes,
      isCompanyRole: access.isCompanyRole,
      isInstitutionAdminRole: access.isInstitutionAdminRole,
      roleConfig,
      effectivePermissions: access.permissions,
      accountPermissionOverrides,
      effectiveFeatureFlags: Array.from(effectiveFeatureMap.values()).sort((a, b) => a.featureCode.localeCompare(b.featureCode)),
      generatedAt: new Date().toISOString()
    }
  };
}

export async function tenant_accessServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'tenant-access-service' };
}
