import { featureEnabled } from './feature-policy.js';
import { db } from '../db.js';
import { resolveScopedInstitution, resolveTenantAccessFromToken } from './tenant-access-service.js';

const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
const INSTITUTION_ACCESS_ROLES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);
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

type SchemaSupport = {
  checked: boolean;
  hasProductCapabilities: boolean;
  hasCapabilityPermissionMap: boolean;
  hasInstitutionRolePermissions: boolean;
  hasOverrideInstitutionColumn: boolean;
  hasCoreCapabilityColumn: boolean;
  hasCapabilityDependencies: boolean;
  hasCapabilityPlanMappings: boolean;
};

const schema: SchemaSupport = {
  checked: false,
  hasProductCapabilities: false,
  hasCapabilityPermissionMap: false,
  hasInstitutionRolePermissions: false,
  hasOverrideInstitutionColumn: false,
  hasCoreCapabilityColumn: false,
  hasCapabilityDependencies: false,
  hasCapabilityPlanMappings: false
};

function normalizeRoleCode(value: unknown): string {
  return String(value || '').trim().toUpperCase();
}

function normalizePermissionCode(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

function normalizeModuleCode(value: unknown): string {
  return String(value || '').trim().toUpperCase() || 'GENERAL';
}

function roleManagementRank(roleCode: unknown): number {
  const code = normalizeRoleCode(roleCode);
  if (!code) return 10;
  return Number(ROLE_MANAGEMENT_RANK[code] || 10);
}

function maxRoleManagementRank(roleCodes: string[]): number {
  const codes = Array.isArray(roleCodes) ? roleCodes : [];
  return codes.reduce((max, code) => Math.max(max, roleManagementRank(code)), 0);
}

function canActorManageTargetRole(access: { roleCodes: string[]; isCompanyRole: boolean }, targetRoleCode: string): boolean {
  const actorMaxRank = maxRoleManagementRank(access.roleCodes || []);
  const targetRank = roleManagementRank(targetRoleCode);
  if (access.isCompanyRole) {
    // Company roles can manage institution-level roles. COMPANY_ASSOCIATE cannot manage peer/higher company roles.
    if ((access.roleCodes || []).some((x) => normalizeRoleCode(x) === 'COMPANY_ASSOCIATE')) {
      return targetRank < roleManagementRank('COMPANY_ASSOCIATE');
    }
    return true;
  }
  return targetRank < actorMaxRank;
}

async function getAccountRoleCodesInInstitution(input: { accountId: string; institutionId: string }): Promise<string[]> {
  const accountId = String(input.accountId || '').trim();
  const institutionId = String(input.institutionId || '').trim();
  if (!accountId || !institutionId) return [];
  const result = await db.query(
    `SELECT DISTINCT r.role_code
     FROM auth_profiles p
     JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE p.account_id = $1::uuid
       AND p.institution_id = $2::uuid
       AND p.is_active = TRUE
     ORDER BY r.role_code ASC`,
    [accountId, institutionId]
  );
  return uniqueSorted((result.rows as Array<{ role_code?: string }>).map((r) => normalizeRoleCode(r.role_code)));
}

async function ensureTargetAccountManageable(input: {
  access: { roleCodes: string[]; isCompanyRole: boolean;allowedCampusIds:string[] };
  accountId: string;
  institutionId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if(!schoolWideAccess(input.access)){
    const outside=await db.query(`SELECT FROM auth_profiles other
      WHERE other.account_id=$1 AND other.institution_id=$2 AND other.is_active
        AND ${outsideCampusScope} LIMIT 1`,[input.accountId,input.institutionId,input.access.allowedCampusIds]);
    if(outside.rowCount)return {ok:false,error:'Not allowed to manage this account'};
  }
  const targetRoles = await getAccountRoleCodesInInstitution({
    accountId: input.accountId,
    institutionId: input.institutionId
  });
  if (!targetRoles.length) return { ok: false, error: 'Not allowed to manage this account' };
  const targetMaxRank = maxRoleManagementRank(targetRoles);
  const actorMaxRank = maxRoleManagementRank(input.access.roleCodes || []);
  if (input.access.isCompanyRole) {
    if ((input.access.roleCodes || []).some((x) => normalizeRoleCode(x) === 'COMPANY_ASSOCIATE') && targetMaxRank >= roleManagementRank('COMPANY_ASSOCIATE')) {
      return { ok: false, error: 'Not allowed to modify users with peer or higher roles' };
    }
    return { ok: true };
  }
  if (targetMaxRank >= actorMaxRank) {
    return { ok: false, error: 'Not allowed to modify users with peer or higher roles' };
  }
  return { ok: true };
}

async function writeAccessAudit(input: {
  access: { accountId?: string; profileId?: string | null; tenantId?: string | null };
  eventCode: string;
  eventStatus?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  payload?: Record<string, unknown>;
}): Promise<void> {
  const accountId = String(input.access.accountId || '').trim();
  if (!accountId) return;
  await db.query(
    `INSERT INTO audit_logs
      (tenant_institution_id, actor_account_id, actor_profile_id, event_code, event_status, module_code, payload_json, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'ACCESS_CONTROL', $6::jsonb, NOW())`,
    [
      String(input.access.tenantId || '').trim() || null,
      accountId,
      String(input.access.profileId || '').trim() || null,
      String(input.eventCode || 'ACCESS_CONTROL_EVENT'),
      input.eventStatus || 'SUCCESS',
      JSON.stringify(input.payload || {})
    ]
  );
}

async function ensureSchema(): Promise<void> {
  if (schema.checked) return;
  const result = await db.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND (
         table_name IN ('product_capabilities', 'capability_permission_map', 'rbac_institution_role_permissions', 'capability_dependencies', 'software_capability_plan_mappings')
         OR (table_name = 'auth_account_permission_overrides' AND column_name = 'institution_id')
       )`
  );

  for (const row of result.rows as Array<{ table_name?: string; column_name?: string }>) {
    const tableName = String(row.table_name || '');
    const columnName = String(row.column_name || '');
    if (tableName === 'product_capabilities') schema.hasProductCapabilities = true;
    if (tableName === 'capability_permission_map') schema.hasCapabilityPermissionMap = true;
    if (tableName === 'rbac_institution_role_permissions') schema.hasInstitutionRolePermissions = true;
    if (tableName === 'capability_dependencies') schema.hasCapabilityDependencies = true;
    if (tableName === 'software_capability_plan_mappings') schema.hasCapabilityPlanMappings = true;
    if (tableName === 'product_capabilities' && columnName === 'is_core_capability') schema.hasCoreCapabilityColumn = true;
    if (tableName === 'auth_account_permission_overrides' && columnName === 'institution_id') {
      schema.hasOverrideInstitutionColumn = true;
    }
  }
  schema.checked = true;
}

// Account overrides affect every profile in the institution, not just the matching profile.
const outsideCampusScope=`(other.campus_id IS NULL OR NOT (other.campus_id=ANY($3::uuid[]))
  OR EXISTS(SELECT FROM auth_profile_campuses pc WHERE pc.profile_id=other.id AND pc.is_active
    AND NOT (pc.campus_id=ANY($3::uuid[]))))`;
function schoolWideAccess(access:{roleCodes:string[];isCompanyRole:boolean}){
  return access.isCompanyRole||access.roleCodes.some(r=>['CHAIRMAN_FOUNDER','SUPER_ADMIN'].includes(r));
}

function canManageSoftware(access: { roleCodes: string[]; isCompanyRole: boolean }): boolean {
  if (access.isCompanyRole) return true;
  return access.roleCodes.some((code) => COMPANY_ROLES.has(normalizeRoleCode(code)));
}

function canManageInstitutionCapabilities(access: { roleCodes: string[]; isCompanyRole: boolean }): boolean {
  if (access.isCompanyRole) return true;
  return access.roleCodes.some((code) => COMPANY_ROLES.has(normalizeRoleCode(code)));
}

function canManageRbac(access: { roleCodes: string[]; isCompanyRole: boolean; permissions: string[] },
  permission: 'rbac.manage' | 'functionality.override' = 'rbac.manage'): boolean {
  if (!access.permissions.includes(permission)) return false;
  if (access.isCompanyRole) return true;
  return access.roleCodes.some((code) => INSTITUTION_ACCESS_ROLES.has(normalizeRoleCode(code)));
}

async function resolveAccess(input: { token: string; targetInstitutionId?: string }) {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false as const, error: 'Token is required' };

  const out = await resolveTenantAccessFromToken({ token, targetInstitutionId: input.targetInstitutionId });
  if (!out.ok) return out;
  return out;
}

type CapabilityRow = {
  plan_allowed?: boolean;
  feature_code: string;
  feature_name: string | null;
  module_code: string | null;
  description: string | null;
  allow_institution_override: boolean | null;
  is_core_capability: boolean | null;
  product_enabled: boolean | null;
  product_config: Record<string, unknown> | null;
  institution_enabled: boolean | null;
  institution_config: Record<string, unknown> | null;
};

type CapabilityView = {
  featureCode: string;
  featureName: string;
  moduleCode: string;
  description: string;
  allowInstitutionOverride: boolean;
  isCoreCapability: boolean;
  productEnabled: boolean;
  institutionEnabled: boolean | null;
  effectiveEnabled: boolean;
  source: 'INSTITUTION' | 'PRODUCT';
  productConfig: Record<string, unknown>;
  institutionConfig: Record<string, unknown>;
  relatedPermissionCodes: string[];
};

type PermissionView = {
  permissionCode: string;
  permissionName: string;
  moduleCode: string;
  relatedCapabilityCodes: string[];
};

type CapabilityPermissionMapRow = {
  capability_code: string;
  capability_module_code: string;
  permission_code: string;
  permission_module_code: string;
};

type CapabilityRegistryRow = {
  id: string;
  feature_code: string;
  feature_name: string;
  module_code: string | null;
  description: string | null;
  allow_institution_override: boolean | null;
  is_core_capability?: boolean | null;
  sort_order: number | null;
  is_active: boolean | null;
};

type AccessControlError = {
  ok: false;
  error: string;
  errorCode?: string;
  details?: Record<string, unknown>;
};

type EffectiveCapabilityState = {
  capabilityId: string;
  featureCode: string;
  featureName: string;
  moduleCode: string;
  allowInstitutionOverride: boolean;
  isCoreCapability: boolean;
  productEnabled: boolean;
  institutionEnabled: boolean | null;
  effectiveEnabled: boolean;
  source: 'PRODUCT' | 'INSTITUTION';
};

type CapabilityDependencyRow = {
  dependency_id: string;
  source_capability_id: string;
  source_capability_code: string;
  source_capability_name: string | null;
  depends_on_capability_id: string;
  depends_on_capability_code: string;
  depends_on_capability_name: string | null;
  dependency_type: string;
  is_active: boolean | null;
};

function asAccessControlError(
  error: string,
  errorCode?: string,
  details?: Record<string, unknown>
): AccessControlError {
  return { ok: false, error, errorCode, details };
}

async function fetchEffectiveCapabilityStates(institutionId: string): Promise<Map<string, EffectiveCapabilityState>> {
  await ensureSchema();
  if (!schema.hasProductCapabilities) return new Map<string, EffectiveCapabilityState>();

  const rows = (
    await db.query(
      `SELECT
         c.id::text AS capability_id,
         c.feature_code,
         c.feature_name,
         c.module_code,
         school_plan_allows($1,c.feature_code) AS plan_allowed,
         c.allow_institution_override,
         ${schema.hasCoreCapabilityColumn ? 'c.is_core_capability' : 'FALSE::boolean AS is_core_capability'},
         pf.is_enabled AS product_enabled,
         inf.is_enabled AS institution_enabled
       FROM product_capabilities c
       LEFT JOIN feature_flags pf
         ON pf.feature_code = c.feature_code
        AND pf.scope_type = 'PRODUCT'
        AND pf.scope_ref_id IS NULL
       LEFT JOIN feature_flags inf
         ON inf.feature_code = c.feature_code
        AND inf.scope_type = 'INSTITUTION'
        AND inf.scope_ref_id = $1::uuid
       WHERE c.is_active = TRUE
       ORDER BY c.feature_code ASC`,
      [institutionId]
    )
  ).rows as Array<{
    capability_id?: string;
    feature_code?: string;
    feature_name?: string | null;
    module_code?: string | null;
    allow_institution_override?: boolean | null;
    plan_allowed: boolean;
    is_core_capability?: boolean | null;
    product_enabled?: boolean | null;
    institution_enabled?: boolean | null;
  }>;

  const out = new Map<string, EffectiveCapabilityState>();
  rows.forEach((row) => {
    const featureCode = String(row.feature_code || '').trim().toUpperCase();
    if (!featureCode) return;
    const allowInstitutionOverride = row.allow_institution_override == null ? true : Boolean(row.allow_institution_override);
    const productEnabled = row.product_enabled == null ? true : Boolean(row.product_enabled);
    const institutionEnabled = row.institution_enabled == null ? null : Boolean(row.institution_enabled);
    const effectiveEnabled = row.plan_allowed && featureEnabled(productEnabled, institutionEnabled, null, allowInstitutionOverride);
    out.set(featureCode, {
      capabilityId: String(row.capability_id || '').trim(),
      featureCode,
      featureName: String(row.feature_name || featureCode).trim(),
      moduleCode: normalizeModuleCode(row.module_code),
      allowInstitutionOverride,
      isCoreCapability: row.is_core_capability == null ? false : Boolean(row.is_core_capability),
      productEnabled,
      institutionEnabled,
      effectiveEnabled,
      source: productEnabled && allowInstitutionOverride && institutionEnabled != null ? 'INSTITUTION' : 'PRODUCT'
    });
  });
  return out;
}

async function fetchActiveCapabilityDependencies(): Promise<CapabilityDependencyRow[]> {
  await ensureSchema();
  if (!schema.hasProductCapabilities || !schema.hasCapabilityDependencies) return [];
  return (
    await db.query(
      `SELECT
         d.id::text AS dependency_id,
         d.source_capability_id::text AS source_capability_id,
         sc.feature_code AS source_capability_code,
         sc.feature_name AS source_capability_name,
         d.depends_on_capability_id::text AS depends_on_capability_id,
         dc.feature_code AS depends_on_capability_code,
         dc.feature_name AS depends_on_capability_name,
         UPPER(d.dependency_type)::text AS dependency_type,
         d.is_active
       FROM capability_dependencies d
       JOIN product_capabilities sc ON sc.id = d.source_capability_id AND sc.is_active = TRUE
       JOIN product_capabilities dc ON dc.id = d.depends_on_capability_id AND dc.is_active = TRUE
       WHERE d.is_active = TRUE
       ORDER BY sc.feature_code ASC, d.dependency_type ASC, dc.feature_code ASC`
    )
  ).rows as CapabilityDependencyRow[];
}

async function resolveDependencyBlocks(input: {
  featureCode: string;
  targetEnabled: boolean;
  institutionId: string;
}): Promise<
  | { ok: true; blocked?: never }
  | { ok: false; error: string; errorCode: 'CORE_CAPABILITY_PROTECTED' | 'DEPENDENCY_UNMET' | 'DEPENDENCY_BLOCKED'; details: Record<string, unknown> }
> {
  const featureCode = String(input.featureCode || '').trim().toUpperCase();
  if (!featureCode) return { ok: true };
  const states = await fetchEffectiveCapabilityStates(input.institutionId);
  const current = states.get(featureCode);
  if (!current) return { ok: true };

  if (!input.targetEnabled && current.isCoreCapability) {
    return {
      ok: false,
      error: `${featureCode} is a core capability and cannot be disabled`,
      errorCode: 'CORE_CAPABILITY_PROTECTED',
      details: { capabilityCode: featureCode }
    };
  }

  const dependencies = await fetchActiveCapabilityDependencies();
  if (!dependencies.length) return { ok: true };

  if (input.targetEnabled) {
    const unmet = dependencies
      .filter((row) => String(row.source_capability_code || '').trim().toUpperCase() === featureCode)
      .filter((row) => String(row.dependency_type || '').toUpperCase() === 'HARD')
      .map((row) => String(row.depends_on_capability_code || '').trim().toUpperCase())
      .filter((depCode) => depCode && depCode !== featureCode)
      .filter((depCode) => !Boolean(states.get(depCode)?.effectiveEnabled));
    if (unmet.length) {
      return {
        ok: false,
        error: `Cannot enable ${featureCode}; required dependency is disabled`,
        errorCode: 'DEPENDENCY_UNMET',
        details: { capabilityCode: featureCode, unmetDependencies: uniqueSorted(unmet) }
      };
    }
    return { ok: true };
  }

  const blockedBy = dependencies
    .filter((row) => String(row.depends_on_capability_code || '').trim().toUpperCase() === featureCode)
    .filter((row) => String(row.dependency_type || '').toUpperCase() === 'HARD')
    .map((row) => String(row.source_capability_code || '').trim().toUpperCase())
    .filter((srcCode) => srcCode && srcCode !== featureCode)
    .filter((srcCode) => Boolean(states.get(srcCode)?.effectiveEnabled));
  if (!blockedBy.length) return { ok: true };
  return {
    ok: false,
    error: `Cannot disable ${featureCode}; active capabilities depend on it`,
    errorCode: 'DEPENDENCY_BLOCKED',
    details: { capabilityCode: featureCode, blockedBy: uniqueSorted(blockedBy) }
  };
}

export async function listCapabilities(input: {
  token: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      roleCode: string;
      canManageSoftware: boolean;
      canManageInstitution: boolean;
      capabilities: Array<{
        featureCode: string;
        featureName: string;
        moduleCode: string;
        description: string;
        allowInstitutionOverride: boolean;
        isCoreCapability: boolean;
        productEnabled: boolean;
        institutionEnabled: boolean | null;
        effectiveEnabled: boolean;
        source: 'INSTITUTION' | 'PRODUCT';
        productConfig: Record<string, unknown>;
        institutionConfig: Record<string, unknown>;
        relatedPermissionCodes: string[];
      }>;
    }
  | { ok: false; error: string }
> {
  await ensureSchema();
  const resolved = await resolveAccess(input);
  if (!resolved.ok) return resolved;
  const access = resolved.access;
  const scoped = await resolveScopedInstitution({
    access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_CAPABILITY_LIST_SCOPE_OVERRIDE',
    auditPayload: { operation: 'listCapabilities' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;

  const rowsResult = schema.hasProductCapabilities
    ? await db.query(
        `SELECT
           c.feature_code,
           c.feature_name,
           c.module_code,
           c.description,
           school_plan_allows($1,c.feature_code) AS plan_allowed,
           c.allow_institution_override,
           ${schema.hasCoreCapabilityColumn ? 'c.is_core_capability' : 'FALSE::boolean AS is_core_capability'},
           pf.is_enabled AS product_enabled,
           pf.config_json AS product_config,
           inf.is_enabled AS institution_enabled,
           inf.config_json AS institution_config
         FROM product_capabilities c
         LEFT JOIN feature_flags pf
           ON pf.feature_code = c.feature_code
          AND pf.scope_type = 'PRODUCT'
          AND pf.scope_ref_id IS NULL
         LEFT JOIN feature_flags inf
           ON inf.feature_code = c.feature_code
          AND inf.scope_type = 'INSTITUTION'
          AND inf.scope_ref_id = $1::uuid
         WHERE c.is_active = TRUE
         ORDER BY c.module_code ASC, c.sort_order ASC, c.feature_code ASC`,
        [institutionId]
      )
    : await db.query(
        `SELECT
           x.feature_code,
           NULL::text AS feature_name,
           NULL::text AS module_code,
           NULL::text AS description,
           TRUE::boolean AS allow_institution_override,
           FALSE::boolean AS is_core_capability,
           pf.is_enabled AS product_enabled,
           pf.config_json AS product_config,
           inf.is_enabled AS institution_enabled,
           inf.config_json AS institution_config
         FROM (
           SELECT DISTINCT feature_code
           FROM feature_flags
           WHERE (scope_type = 'PRODUCT' AND scope_ref_id IS NULL)
              OR (scope_type = 'INSTITUTION' AND scope_ref_id = $1::uuid)
         ) x
         LEFT JOIN feature_flags pf
           ON pf.feature_code = x.feature_code
          AND pf.scope_type = 'PRODUCT'
          AND pf.scope_ref_id IS NULL
         LEFT JOIN feature_flags inf
           ON inf.feature_code = x.feature_code
          AND inf.scope_type = 'INSTITUTION'
          AND inf.scope_ref_id = $1::uuid
         ORDER BY x.feature_code ASC`,
        [institutionId]
      );

  const capabilities: CapabilityView[] = (rowsResult.rows as CapabilityRow[]).map((row) => {
    const allowInstitutionOverride = row.allow_institution_override == null ? true : Boolean(row.allow_institution_override);
    const productEnabled = row.product_enabled ?? true;
    const institutionEnabled = row.institution_enabled == null ? null : Boolean(row.institution_enabled);
    const effectiveEnabled = row.plan_allowed!==false && featureEnabled(productEnabled, institutionEnabled, null, allowInstitutionOverride);
    return {
      planRestricted: row.plan_allowed===false,
      featureCode: String(row.feature_code || '').trim(),
      featureName: String(row.feature_name || row.feature_code || '').trim(),
      moduleCode: normalizeModuleCode(row.module_code),
      description: String(row.description || '').trim(),
      allowInstitutionOverride,
      isCoreCapability: row.is_core_capability == null ? false : Boolean(row.is_core_capability),
      productEnabled,
      institutionEnabled,
      effectiveEnabled,
      source: productEnabled && allowInstitutionOverride && institutionEnabled != null ? ('INSTITUTION' as const) : ('PRODUCT' as const),
      productConfig: (row.product_config || {}) as Record<string, unknown>,
      institutionConfig: (row.institution_config || {}) as Record<string, unknown>,
      relatedPermissionCodes: [] as string[]
    };
  });

  const permissionResult = await db.query(
    `SELECT permission_code, module_code
     FROM rbac_permissions
     WHERE is_active = TRUE
     ORDER BY permission_code ASC`
  );
  const permissions = (permissionResult.rows as Array<{ permission_code?: string; module_code?: string }>)
    .map((row) => ({
      permissionCode: normalizePermissionCode(row.permission_code),
      moduleCode: normalizeModuleCode(row.module_code)
    }))
    .filter((row) => row.permissionCode);

  const explicitMapRows: CapabilityPermissionMapRow[] = schema.hasCapabilityPermissionMap
    ? (
        await db.query(
          `SELECT
             c.feature_code AS capability_code,
             COALESCE(c.module_code, 'GENERAL') AS capability_module_code,
             p.permission_code,
             COALESCE(p.module_code, 'GENERAL') AS permission_module_code
           FROM capability_permission_map m
           JOIN product_capabilities c
             ON c.id = m.capability_id
            AND c.is_active = TRUE
           JOIN rbac_permissions p
             ON p.id = m.permission_id
            AND p.is_active = TRUE
           WHERE m.is_active = TRUE
           ORDER BY c.feature_code ASC, p.permission_code ASC`
        )
      ).rows as CapabilityPermissionMapRow[]
    : [];

  const modulePermissions = new Map<string, string[]>();
  permissions.forEach((row) => {
    const bucket = modulePermissions.get(row.moduleCode) || [];
    bucket.push(row.permissionCode);
    modulePermissions.set(row.moduleCode, bucket);
  });

  const permissionsByCapability = new Map<string, string[]>();
  explicitMapRows.forEach((row) => {
    const capabilityCode = String(row.capability_code || '').trim().toUpperCase();
    const permissionCode = normalizePermissionCode(row.permission_code);
    if (!capabilityCode || !permissionCode) return;
    const bucket = permissionsByCapability.get(capabilityCode) || [];
    bucket.push(permissionCode);
    permissionsByCapability.set(capabilityCode, bucket);
  });

  capabilities.forEach((capability) => {
    const capabilityCode = String(capability.featureCode || '').trim().toUpperCase();
    const explicit = permissionsByCapability.get(capabilityCode) || [];
    const fallback = modulePermissions.get(normalizeModuleCode(capability.moduleCode)) || [];
    capability.relatedPermissionCodes = uniqueSorted(explicit.length ? explicit : fallback);
  });

  return {
    ok: true,
    institutionId,
    roleCode: access.roleCode,
    canManageSoftware: canManageSoftware(access),
    canManageInstitution: canManageInstitutionCapabilities(access),
    capabilities
  };
}

export async function upsertSoftwareCapability(input: {
  token: string;
  featureCode: string;
  isEnabled: boolean;
  config?: Record<string, unknown>;
}): Promise<{ ok: true } | AccessControlError> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) return asAccessControlError('Not allowed to manage software capabilities');

  const featureCode = String(input.featureCode || '').trim().toUpperCase();
  if (!featureCode) return asAccessControlError('featureCode is required');
  const config = input.config && typeof input.config === 'object' && !Array.isArray(input.config) ? input.config : {};

  if (schema.hasProductCapabilities) {
    const check = await db.query(
      `SELECT feature_code
       FROM product_capabilities
       WHERE feature_code = $1
         AND is_active = TRUE`,
      [featureCode]
    );
    if (!check.rowCount) return asAccessControlError('Unknown capability code');
  }

  const dependencyGate = await resolveDependencyBlocks({
    featureCode,
    targetEnabled: Boolean(input.isEnabled),
    institutionId: String(resolved.access.tenantId || '').trim()
  });
  if (!dependencyGate.ok) {
    await writeAccessAudit({
      access: resolved.access,
      eventCode: 'CAPABILITY_SOFTWARE_UPDATE_DENIED',
      eventStatus: 'DENIED',
      payload: {
        featureCode,
        attemptedEnabled: Boolean(input.isEnabled),
        reasonCode: dependencyGate.errorCode,
        details: dependencyGate.details || {}
      }
    });
    return asAccessControlError(dependencyGate.error, dependencyGate.errorCode, dependencyGate.details);
  }

  const updateResult = await db.query(
    `UPDATE feature_flags
     SET is_enabled = $2,
         config_json = $3::jsonb,
         updated_at = NOW()
     WHERE feature_code = $1
       AND scope_type = 'PRODUCT'
       AND scope_ref_id IS NULL`,
    [featureCode, Boolean(input.isEnabled), JSON.stringify(config)]
  );

  if (!updateResult.rowCount) {
    await db.query(
      `INSERT INTO feature_flags
        (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
       VALUES ($1, 'PRODUCT', NULL, $2, $3::jsonb, NOW(), NOW())`,
      [featureCode, Boolean(input.isEnabled), JSON.stringify(config)]
    );
  }

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_SOFTWARE_UPDATED',
    payload: {
      featureCode,
      isEnabled: Boolean(input.isEnabled)
    }
  });
  return { ok: true };
}

export async function upsertInstitutionCapability(input: {
  token: string;
  featureCode: string;
  isEnabled: boolean;
  useProductDefault?: boolean;
  targetInstitutionId?: string;
  config?: Record<string, unknown>;
}): Promise<{ ok: true } | AccessControlError> {
  await ensureSchema();
  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageInstitutionCapabilities(resolved.access)) return asAccessControlError('Not allowed to manage institution capabilities');

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_CAPABILITY_INSTITUTION_SCOPE_OVERRIDE',
    auditPayload: { operation: 'upsertInstitutionCapability' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const featureCode = String(input.featureCode || '').trim().toUpperCase();
  if (!featureCode) return asAccessControlError('featureCode is required');
  const config = input.config && typeof input.config === 'object' && !Array.isArray(input.config) ? input.config : {};

  if (schema.hasProductCapabilities) {
    const check = await db.query(
      `SELECT feature_code, allow_institution_override,
         NOT EXISTS(SELECT FROM institution_licenses WHERE institution_id=$2 AND feature_plan IS NOT NULL)
           OR school_plan_allows($2,feature_code) AS plan_allowed
       FROM product_capabilities
       WHERE feature_code = $1
         AND is_active = TRUE`,
      [featureCode,institutionId]
    );
    if (!check.rowCount) return asAccessControlError('Unknown capability code');
    if (!check.rows[0].plan_allowed) return asAccessControlError('This feature is restricted for this school.');
    if (!Boolean(check.rows[0].allow_institution_override)) {
      return asAccessControlError('Institution override not allowed for this capability');
    }
  }

  if (Boolean(input.useProductDefault)) {
    await db.query(
      `DELETE FROM feature_flags
       WHERE feature_code = $1
         AND scope_type = 'INSTITUTION'
         AND scope_ref_id = $2::uuid`,
      [featureCode, institutionId]
    );
    await writeAccessAudit({
      access: resolved.access,
      eventCode: 'CAPABILITY_INSTITUTION_RESET',
      payload: {
        institutionId,
        featureCode,
        source: 'PRODUCT_DEFAULT'
      }
    });
    return { ok: true };
  }

  const states = await fetchEffectiveCapabilityStates(institutionId);
  const current = states.get(featureCode);
  const productEnabled = current ? current.productEnabled : true;
  if (Boolean(input.isEnabled) && !productEnabled) {
    const details = { capabilityCode: featureCode, productEnabled: false };
    await writeAccessAudit({
      access: resolved.access,
      eventCode: 'CAPABILITY_INSTITUTION_UPDATE_DENIED',
      eventStatus: 'DENIED',
      payload: {
        institutionId,
        featureCode,
        attemptedEnabled: true,
        reasonCode: 'DEPENDENCY_UNMET',
        details
      }
    });
    return asAccessControlError('Cannot enable capability at institution level while software default is disabled', 'DEPENDENCY_UNMET', details);
  }

  const dependencyGate = await resolveDependencyBlocks({
    featureCode,
    targetEnabled: Boolean(input.isEnabled),
    institutionId
  });
  if (!dependencyGate.ok) {
    await writeAccessAudit({
      access: resolved.access,
      eventCode: 'CAPABILITY_INSTITUTION_UPDATE_DENIED',
      eventStatus: 'DENIED',
      payload: {
        institutionId,
        featureCode,
        attemptedEnabled: Boolean(input.isEnabled),
        reasonCode: dependencyGate.errorCode,
        details: dependencyGate.details || {}
      }
    });
    return asAccessControlError(dependencyGate.error, dependencyGate.errorCode, dependencyGate.details);
  }

  const updateResult = await db.query(
    `UPDATE feature_flags
     SET is_enabled = $3,
         config_json = $4::jsonb,
         updated_at = NOW()
     WHERE feature_code = $1
       AND scope_type = 'INSTITUTION'
       AND scope_ref_id = $2::uuid`,
    [featureCode, institutionId, Boolean(input.isEnabled), JSON.stringify(config)]
  );
  if (!updateResult.rowCount) {
    await db.query(
      `INSERT INTO feature_flags
        (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
       VALUES ($1, 'INSTITUTION', $2::uuid, $3, $4::jsonb, NOW(), NOW())`,
      [featureCode, institutionId, Boolean(input.isEnabled), JSON.stringify(config)]
    );
  }

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_INSTITUTION_UPDATED',
    payload: {
      institutionId,
      featureCode,
      isEnabled: Boolean(input.isEnabled)
    }
  });
  return { ok: true };
}

export async function getRolePermissionMatrix(input: {
  token: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      roleCode: string;
      canManage: boolean;
      roles: Array<{ roleCode: string; roleName: string; roleScope: string }>;
      permissions: Array<{ permissionCode: string; permissionName: string; moduleCode: string; relatedCapabilityCodes: string[] }>;
      rolePermissions: Array<{ roleCode: string; permissionCode: string; isAllowed: boolean; source: 'GLOBAL' | 'INSTITUTION' }>;
    }
  | { ok: false; error: string }
> {
  await ensureSchema();
  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;

  const access = resolved.access;
  if (!canManageRbac(access)) return { ok: false, error: 'Not allowed to view RBAC' };
  const scoped = await resolveScopedInstitution({
    access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_RBAC_MATRIX_SCOPE_OVERRIDE',
    auditPayload: { operation: 'getRolePermissionMatrix' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;

  const [rolesResult, permissionsResult, globalResult, institutionResult] = await Promise.all([
    db.query(
      `SELECT id, role_code, role_name, role_scope
       FROM roles
       WHERE is_active = TRUE
       ORDER BY role_scope ASC, role_name ASC, role_code ASC`
    ),
    db.query(
      `SELECT id, permission_code, permission_name, module_code
       FROM rbac_permissions
       WHERE is_active = TRUE
       ORDER BY module_code ASC, permission_code ASC`
    ),
    db.query(
      `SELECT rp.role_id::text AS role_id, rp.permission_id::text AS permission_id
       FROM rbac_role_permissions rp
       WHERE rp.is_active = TRUE`
    ),
    schema.hasInstitutionRolePermissions
      ? db.query(
          `SELECT role_id::text AS role_id, permission_id::text AS permission_id, is_allowed
           FROM rbac_institution_role_permissions
           WHERE institution_id = $1::uuid
             AND is_active = TRUE`,
          [institutionId]
        )
      : Promise.resolve({ rows: [] })
  ]);

  const roles = (rolesResult.rows as Array<{ role_code: string; role_name: string; role_scope: string }>).map((row) => ({
    roleCode: String(row.role_code || ''),
    roleName: String(row.role_name || row.role_code || ''),
    roleScope: String(row.role_scope || '')
  }));

  const permissions: PermissionView[] = (permissionsResult.rows as Array<{ permission_code: string; permission_name: string; module_code: string }>).map((row) => ({
    permissionCode: String(row.permission_code || ''),
    permissionName: String(row.permission_name || row.permission_code || ''),
    moduleCode: normalizeModuleCode(row.module_code),
    relatedCapabilityCodes: [] as string[]
  }));

  const capabilityRows = schema.hasProductCapabilities
    ? (
        await db.query(
          `SELECT feature_code, module_code
           FROM product_capabilities
           WHERE is_active = TRUE
           ORDER BY module_code ASC, feature_code ASC`
        )
      ).rows as Array<{ feature_code?: string; module_code?: string }>
    : (
        await db.query(
          `SELECT DISTINCT feature_code
           FROM feature_flags
           WHERE scope_type = 'PRODUCT'
           ORDER BY feature_code ASC`
        )
      ).rows.map((row: { feature_code?: string }) => ({ feature_code: row.feature_code, module_code: 'GENERAL' }));

  const explicitMapRows: CapabilityPermissionMapRow[] = schema.hasCapabilityPermissionMap
    ? (
        await db.query(
          `SELECT
             c.feature_code AS capability_code,
             COALESCE(c.module_code, 'GENERAL') AS capability_module_code,
             p.permission_code,
             COALESCE(p.module_code, 'GENERAL') AS permission_module_code
           FROM capability_permission_map m
           JOIN product_capabilities c
             ON c.id = m.capability_id
            AND c.is_active = TRUE
           JOIN rbac_permissions p
             ON p.id = m.permission_id
            AND p.is_active = TRUE
           WHERE m.is_active = TRUE
           ORDER BY c.feature_code ASC, p.permission_code ASC`
        )
      ).rows as CapabilityPermissionMapRow[]
    : [];

  const capabilitiesByModule = new Map<string, string[]>();
  capabilityRows.forEach((row: { feature_code?: string; module_code?: string }) => {
    const moduleCode = normalizeModuleCode(row.module_code);
    const featureCode = String(row.feature_code || '').trim().toUpperCase();
    if (!featureCode) return;
    const bucket = capabilitiesByModule.get(moduleCode) || [];
    bucket.push(featureCode);
    capabilitiesByModule.set(moduleCode, bucket);
  });

  const capabilityByPermission = new Map<string, string[]>();
  explicitMapRows.forEach((row) => {
    const permissionCode = normalizePermissionCode(row.permission_code);
    const capabilityCode = String(row.capability_code || '').trim().toUpperCase();
    if (!permissionCode || !capabilityCode) return;
    const bucket = capabilityByPermission.get(permissionCode) || [];
    bucket.push(capabilityCode);
    capabilityByPermission.set(permissionCode, bucket);
  });

  permissions.forEach((permission) => {
    const explicit = capabilityByPermission.get(normalizePermissionCode(permission.permissionCode)) || [];
    const fallback = capabilitiesByModule.get(normalizeModuleCode(permission.moduleCode)) || [];
    permission.relatedCapabilityCodes = uniqueSorted(explicit.length ? explicit : fallback);
  });

  const roleCodeById = new Map(
    (rolesResult.rows as Array<{ id: string; role_code: string }>).map((row) => [String(row.id), String(row.role_code)])
  );
  const permissionCodeById = new Map(
    (permissionsResult.rows as Array<{ id: string; permission_code: string }>).map((row) => [String(row.id), String(row.permission_code)])
  );

  const globalSet = new Set(
    (globalResult.rows as Array<{ role_id: string; permission_id: string }>)
      .map((row) => `${String(row.role_id)}::${String(row.permission_id)}`)
  );

  const institutionMap = new Map(
    (institutionResult.rows as Array<{ role_id: string; permission_id: string; is_allowed: boolean }>)
      .map((row) => [`${String(row.role_id)}::${String(row.permission_id)}`, Boolean(row.is_allowed)])
  );

  const rolePermissions: Array<{ roleCode: string; permissionCode: string; isAllowed: boolean; source: 'GLOBAL' | 'INSTITUTION' }> = [];

  for (const roleRow of rolesResult.rows as Array<{ id: string; role_code: string }>) {
    for (const permissionRow of permissionsResult.rows as Array<{ id: string; permission_code: string }>) {
      const key = `${String(roleRow.id)}::${String(permissionRow.id)}`;
      const hasGlobal = globalSet.has(key);
      const hasInstitution = institutionMap.has(key);
      const isAllowed = hasInstitution ? Boolean(institutionMap.get(key)) : hasGlobal;
      if (!isAllowed && !hasInstitution && !hasGlobal) continue;
      rolePermissions.push({
        roleCode: String(roleRow.role_code || ''),
        permissionCode: String(permissionRow.permission_code || ''),
        isAllowed,
        source: hasInstitution ? 'INSTITUTION' : 'GLOBAL'
      });
    }
  }

  return {
    ok: true,
    institutionId,
    roleCode: access.roleCode,
    canManage: canManageRbac(access),
    roles,
    permissions,
    rolePermissions
  };
}

export async function getSoftwareRolePermissionMatrix(input: {
  token: string;
}): Promise<
  | {
      ok: true;
      roleCode: string;
      canManage: boolean;
      roles: Array<{ roleCode: string; roleName: string; roleScope: string }>;
      permissions: Array<{ permissionCode: string; permissionName: string; moduleCode: string; relatedCapabilityCodes: string[] }>;
      rolePermissions: Array<{ roleCode: string; permissionCode: string; isAllowed: boolean; source: 'GLOBAL' }>;
    }
  | { ok: false; error: string }
> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  const access = resolved.access;
  if (!access.isCompanyRole || !canManageRbac(access)) return { ok: false, error: 'Not allowed to view software RBAC' };

  const [rolesResult, permissionsResult, globalResult] = await Promise.all([
    db.query(
      `SELECT id, role_code, role_name, role_scope
       FROM roles
       WHERE is_active = TRUE
       ORDER BY role_scope ASC, role_name ASC, role_code ASC`
    ),
    db.query(
      `SELECT id, permission_code, permission_name, module_code
       FROM rbac_permissions
       WHERE is_active = TRUE
       ORDER BY module_code ASC, permission_code ASC`
    ),
    db.query(
      `SELECT rp.role_id::text AS role_id, rp.permission_id::text AS permission_id
       FROM rbac_role_permissions rp
       WHERE rp.is_active = TRUE`
    )
  ]);

  const roles = (rolesResult.rows as Array<{ role_code: string; role_name: string; role_scope: string }>).map((row) => ({
    roleCode: String(row.role_code || ''),
    roleName: String(row.role_name || row.role_code || ''),
    roleScope: String(row.role_scope || '')
  }));

  const permissions: PermissionView[] = (permissionsResult.rows as Array<{ permission_code: string; permission_name: string; module_code: string }>).map((row) => ({
    permissionCode: String(row.permission_code || ''),
    permissionName: String(row.permission_name || row.permission_code || ''),
    moduleCode: normalizeModuleCode(row.module_code),
    relatedCapabilityCodes: [] as string[]
  }));

  const capabilityRows = schema.hasProductCapabilities
    ? (
        await db.query(
          `SELECT feature_code, module_code
           FROM product_capabilities
           WHERE is_active = TRUE
           ORDER BY module_code ASC, feature_code ASC`
        )
      ).rows as Array<{ feature_code?: string; module_code?: string }>
    : (
        await db.query(
          `SELECT DISTINCT feature_code
           FROM feature_flags
           WHERE scope_type = 'PRODUCT'
           ORDER BY feature_code ASC`
        )
      ).rows.map((row: { feature_code?: string }) => ({ feature_code: row.feature_code, module_code: 'GENERAL' }));

  const explicitMapRows: CapabilityPermissionMapRow[] = schema.hasCapabilityPermissionMap
    ? (
        await db.query(
          `SELECT
             c.feature_code AS capability_code,
             COALESCE(c.module_code, 'GENERAL') AS capability_module_code,
             p.permission_code,
             COALESCE(p.module_code, 'GENERAL') AS permission_module_code
           FROM capability_permission_map m
           JOIN product_capabilities c
             ON c.id = m.capability_id
            AND c.is_active = TRUE
           JOIN rbac_permissions p
             ON p.id = m.permission_id
            AND p.is_active = TRUE
           WHERE m.is_active = TRUE
           ORDER BY c.feature_code ASC, p.permission_code ASC`
        )
      ).rows as CapabilityPermissionMapRow[]
    : [];

  const capabilitiesByModule = new Map<string, string[]>();
  capabilityRows.forEach((row: { feature_code?: string; module_code?: string }) => {
    const moduleCode = normalizeModuleCode(row.module_code);
    const featureCode = String(row.feature_code || '').trim().toUpperCase();
    if (!featureCode) return;
    const bucket = capabilitiesByModule.get(moduleCode) || [];
    bucket.push(featureCode);
    capabilitiesByModule.set(moduleCode, bucket);
  });

  const capabilityByPermission = new Map<string, string[]>();
  explicitMapRows.forEach((row) => {
    const permissionCode = normalizePermissionCode(row.permission_code);
    const capabilityCode = String(row.capability_code || '').trim().toUpperCase();
    if (!permissionCode || !capabilityCode) return;
    const bucket = capabilityByPermission.get(permissionCode) || [];
    bucket.push(capabilityCode);
    capabilityByPermission.set(permissionCode, bucket);
  });

  permissions.forEach((permission) => {
    const explicit = capabilityByPermission.get(normalizePermissionCode(permission.permissionCode)) || [];
    const fallback = capabilitiesByModule.get(normalizeModuleCode(permission.moduleCode)) || [];
    permission.relatedCapabilityCodes = uniqueSorted(explicit.length ? explicit : fallback);
  });

  const rolePermissions: Array<{ roleCode: string; permissionCode: string; isAllowed: boolean; source: 'GLOBAL' }> = [];
  const roleCodeById = new Map((rolesResult.rows as Array<{ id: string; role_code: string }>).map((row) => [String(row.id), String(row.role_code)]));
  const permissionCodeById = new Map(
    (permissionsResult.rows as Array<{ id: string; permission_code: string }>).map((row) => [String(row.id), String(row.permission_code)])
  );
  (globalResult.rows as Array<{ role_id: string; permission_id: string }>).forEach((row) => {
    const roleCode = roleCodeById.get(String(row.role_id || '')) || '';
    const permissionCode = permissionCodeById.get(String(row.permission_id || '')) || '';
    if (!roleCode || !permissionCode) return;
    rolePermissions.push({
      roleCode,
      permissionCode,
      isAllowed: true,
      source: 'GLOBAL'
    });
  });

  return {
    ok: true,
    roleCode: access.roleCode,
    canManage: canManageSoftware(access),
    roles,
    permissions,
    rolePermissions
  };
}

export async function upsertSoftwareRolePermission(input: {
  token: string;
  roleCode: string;
  permissionCode: string;
  isAllowed: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!resolved.access.isCompanyRole || !canManageRbac(resolved.access)) return { ok: false, error: 'Not allowed to manage software RBAC' };

  const roleCode = normalizeRoleCode(input.roleCode);
  if (roleCode === 'COMPANY_CEO' && !input.isAllowed) {
    return { ok: false, error: 'Company CEO always has all active software permissions.' };
  }
  const permissionCode = normalizePermissionCode(input.permissionCode);
  if (!roleCode || !permissionCode) return { ok: false, error: 'roleCode and permissionCode are required' };
  if (!canActorManageTargetRole(resolved.access, roleCode)) {
    return { ok: false, error: 'Not allowed to modify peer or higher roles' };
  }

  const roleResult = await db.query(`SELECT id FROM roles WHERE role_code = $1 AND is_active = TRUE LIMIT 1`, [roleCode]);
  if (!roleResult.rowCount) return { ok: false, error: 'Unknown roleCode' };
  const permissionResult = await db.query(
    `SELECT id FROM rbac_permissions WHERE permission_code = $1 AND is_active = TRUE LIMIT 1`,
    [permissionCode]
  );
  if (!permissionResult.rowCount) return { ok: false, error: 'Unknown permissionCode' };
  const roleId = String(roleResult.rows[0].id);
  const permissionId = String(permissionResult.rows[0].id);

  if (Boolean(input.isAllowed)) {
    await db.query(
      `INSERT INTO rbac_role_permissions
        (role_id, permission_id, is_active, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, TRUE, NOW(), NOW())
       ON CONFLICT (role_id, permission_id) DO UPDATE
         SET is_active = TRUE,
             updated_at = NOW()`,
      [roleId, permissionId]
    );
  } else {
    await db.query(
      `UPDATE rbac_role_permissions
       SET is_active = FALSE,
           updated_at = NOW()
       WHERE role_id = $1::uuid
         AND permission_id = $2::uuid`,
      [roleId, permissionId]
    );
  }

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'RBAC_SOFTWARE_ROLE_PERMISSION_UPDATED',
    payload: {
      roleCode,
      permissionCode,
      isAllowed: Boolean(input.isAllowed)
    }
  });
  return { ok: true };
}

export async function resetSoftwareRolePermissions(input: {
  token: string;
  roleCode: string;
  moduleCode?: string;
}): Promise<{ ok: true; cleared: number } | { ok: false; error: string }> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!resolved.access.isCompanyRole || !canManageRbac(resolved.access)) return { ok: false, error: 'Not allowed to manage software RBAC' };

  const roleCode = normalizeRoleCode(input.roleCode);
  const moduleCode = String(input.moduleCode || '').trim().toUpperCase();
  if (roleCode === 'COMPANY_CEO') {
    return { ok: false, error: 'Company CEO software permissions cannot be reset.' };
  }
  if (!roleCode) return { ok: false, error: 'roleCode is required' };
  if (!canActorManageTargetRole(resolved.access, roleCode)) {
    return { ok: false, error: 'Not allowed to modify peer or higher roles' };
  }

  const roleResult = await db.query(`SELECT id FROM roles WHERE role_code = $1 AND is_active = TRUE LIMIT 1`, [roleCode]);
  if (!roleResult.rowCount) return { ok: false, error: 'Unknown roleCode' };
  const roleId = String(roleResult.rows[0].id);

  const resetResult = moduleCode
    ? await db.query(
        `UPDATE rbac_role_permissions
         SET is_active = FALSE,
             updated_at = NOW()
         WHERE role_id = $1::uuid
           AND permission_id IN (
             SELECT id
             FROM rbac_permissions
             WHERE is_active = TRUE
               AND UPPER(COALESCE(module_code, 'GENERAL')) = $2
           )
           AND is_active = TRUE`,
        [roleId, moduleCode]
      )
    : await db.query(
        `UPDATE rbac_role_permissions
         SET is_active = FALSE,
             updated_at = NOW()
         WHERE role_id = $1::uuid
           AND is_active = TRUE`,
        [roleId]
      );

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'RBAC_SOFTWARE_ROLE_PERMISSION_RESET',
    payload: {
      roleCode,
      moduleCode: moduleCode || null,
      cleared: Number(resetResult.rowCount || 0)
    }
  });

  return { ok: true, cleared: Number(resetResult.rowCount || 0) };
}

export async function upsertInstitutionRolePermission(input: {
  token: string;
  roleCode: string;
  permissionCode: string;
  isAllowed: boolean;
  targetInstitutionId?: string;
  reason?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  if (!schema.hasInstitutionRolePermissions) {
    return { ok: false, error: 'Institution role permission table not found. Run latest migration.' };
  }

  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageRbac(resolved.access)) return { ok: false, error: 'Not allowed to manage RBAC' };

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_RBAC_UPSERT_SCOPE_OVERRIDE',
    auditPayload: { operation: 'upsertInstitutionRolePermission' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const roleCode = normalizeRoleCode(input.roleCode);
  const permissionCode = normalizePermissionCode(input.permissionCode);
  if (!roleCode || !permissionCode) return { ok: false, error: 'roleCode and permissionCode are required' };
  if (!canActorManageTargetRole(resolved.access, roleCode)) {
    return { ok: false, error: 'Not allowed to modify peer or higher roles' };
  }

  const roleResult = await db.query(`SELECT id FROM roles WHERE role_code = $1 AND is_active = TRUE LIMIT 1`, [roleCode]);
  if (!roleResult.rowCount) return { ok: false, error: 'Unknown roleCode' };
  const permissionResult = await db.query(
    `SELECT id FROM rbac_permissions WHERE permission_code = $1 AND is_active = TRUE LIMIT 1`,
    [permissionCode]
  );
  if (!permissionResult.rowCount) return { ok: false, error: 'Unknown permissionCode' };

  await db.query(
    `INSERT INTO rbac_institution_role_permissions
      (institution_id, role_id, permission_id, is_allowed, reason, created_by_account_id, created_at, updated_at, is_active)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid, NOW(), NOW(), TRUE)
     ON CONFLICT (institution_id, role_id, permission_id) DO UPDATE
       SET is_allowed = EXCLUDED.is_allowed,
           reason = EXCLUDED.reason,
           created_by_account_id = EXCLUDED.created_by_account_id,
           is_active = TRUE,
           updated_at = NOW()`,
    [
      institutionId,
      String(roleResult.rows[0].id),
      String(permissionResult.rows[0].id),
      Boolean(input.isAllowed),
      String(input.reason || '').trim() || null,
      resolved.access.accountId
    ]
  );
  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'RBAC_ROLE_PERMISSION_UPDATED',
    payload: {
      institutionId,
      roleCode,
      permissionCode,
      isAllowed: Boolean(input.isAllowed)
    }
  });
  return { ok: true };
}

export async function resetInstitutionRolePermissions(input: {
  token: string;
  roleCode: string;
  moduleCode?: string;
  targetInstitutionId?: string;
}): Promise<{ ok: true; cleared: number } | { ok: false; error: string }> {
  await ensureSchema();
  if (!schema.hasInstitutionRolePermissions) {
    return { ok: false, error: 'Institution role permission table not found. Run latest migration.' };
  }

  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageRbac(resolved.access)) return { ok: false, error: 'Not allowed to manage RBAC' };

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_RBAC_RESET_SCOPE_OVERRIDE',
    auditPayload: { operation: 'resetInstitutionRolePermissions' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const roleCode = normalizeRoleCode(input.roleCode);
  const moduleCode = String(input.moduleCode || '').trim().toUpperCase();
  if (!roleCode) return { ok: false, error: 'roleCode is required' };
  if (!canActorManageTargetRole(resolved.access, roleCode)) {
    return { ok: false, error: 'Not allowed to modify peer or higher roles' };
  }

  const roleResult = await db.query(`SELECT id FROM roles WHERE role_code = $1 AND is_active = TRUE LIMIT 1`, [roleCode]);
  if (!roleResult.rowCount) return { ok: false, error: 'Unknown roleCode' };
  const roleId = String(roleResult.rows[0].id);

  const deleteResult = moduleCode
    ? await db.query(
        `DELETE FROM rbac_institution_role_permissions
         WHERE institution_id = $1::uuid
           AND role_id = $2::uuid
           AND permission_id IN (
             SELECT id
             FROM rbac_permissions
             WHERE is_active = TRUE
               AND UPPER(COALESCE(module_code, 'GENERAL')) = $3
           )`,
        [institutionId, roleId, moduleCode]
      )
    : await db.query(
        `DELETE FROM rbac_institution_role_permissions
         WHERE institution_id = $1::uuid
           AND role_id = $2::uuid`,
        [institutionId, roleId]
      );

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'RBAC_ROLE_PERMISSION_RESET',
    payload: {
      institutionId,
      roleCode,
      moduleCode: moduleCode || null,
      cleared: Number(deleteResult.rowCount || 0)
    }
  });

  return { ok: true, cleared: Number(deleteResult.rowCount || 0) };
}

export async function searchInstitutionAccounts(input: {
  token: string;
  q: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      accounts: Array<{ accountId: string; displayName: string; mobile: string; roles: string[] }>;
    }
  | { ok: false; error: string }
> {
  const query = String(input.q || '').trim();
  if (!query) return { ok: true, institutionId: '', accounts: [] };

  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageRbac(resolved.access, 'functionality.override')) return { ok: false, error: 'Not allowed to view account access' };

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_ACCOUNT_SEARCH_SCOPE_OVERRIDE',
    auditPayload: { operation: 'searchInstitutionAccounts' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;

  const result = await db.query(
    `SELECT
       a.id::text AS account_id,
       a.mobile,
       COALESCE(MAX(p.display_name), a.mobile) AS display_name,
       COALESCE(array_remove(array_agg(DISTINCT r.role_code), NULL), ARRAY[]::text[]) AS roles
     FROM auth_accounts a
     JOIN auth_profiles p
       ON p.account_id = a.id
      AND p.institution_id = $1::uuid
      AND p.is_active = TRUE
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     LEFT JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE a.is_active = TRUE
       AND (
         a.mobile ILIKE $2
         OR p.display_name ILIKE $2
       )
       AND ($4 OR NOT EXISTS(SELECT FROM auth_profiles other WHERE other.account_id=a.id
         AND other.institution_id=$1 AND other.is_active AND ${outsideCampusScope}))
     GROUP BY a.id, a.mobile
     ORDER BY display_name ASC
     LIMIT 30`,
    [institutionId,`%${query}%`,resolved.access.allowedCampusIds,schoolWideAccess(resolved.access)]
  );

  const filteredAccounts = (result.rows as Array<{ account_id: string; display_name: string; mobile: string; roles: string[] }>)
    .map((row) => ({
      accountId: String(row.account_id || ''),
      displayName: String(row.display_name || row.mobile || ''),
      mobile: String(row.mobile || ''),
      roles: uniqueSorted((Array.isArray(row.roles) ? row.roles : []).map((x) => normalizeRoleCode(x)))
    }))
    .filter((row) => {
      const targetMaxRank = maxRoleManagementRank(row.roles);
      const actorMaxRank = maxRoleManagementRank(resolved.access.roleCodes || []);
      if (resolved.access.isCompanyRole) {
        if ((resolved.access.roleCodes || []).some((x) => normalizeRoleCode(x) === 'COMPANY_ASSOCIATE')) {
          return targetMaxRank < roleManagementRank('COMPANY_ASSOCIATE');
        }
        return true;
      }
      return targetMaxRank < actorMaxRank;
    });

  return {
    ok: true,
    institutionId,
    accounts: filteredAccounts
  };
}

type OverrideRow = {
  permission_code: string;
  effect: 'ALLOW' | 'REVOKE';
  reason: string | null;
  valid_from: string | null;
  valid_until: string | null;
};

export async function getAccountPermissionOverrides(input: {
  token: string;
  accountId: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      accountId: string;
      overrides: Array<{
        permissionCode: string;
        effect: 'ALLOW' | 'REVOKE';
        reason: string | null;
        validFrom: string | null;
        validUntil: string | null;
      }>;
    }
  | { ok: false; error: string }
> {
  await ensureSchema();
  const accountId = String(input.accountId || '').trim();
  if (!accountId) return { ok: false, error: 'accountId is required' };

  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageRbac(resolved.access, 'functionality.override')) return { ok: false, error: 'Not allowed to view account overrides' };

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_ACCOUNT_OVERRIDES_SCOPE_OVERRIDE',
    auditPayload: { operation: 'getAccountPermissionOverrides' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const targetGuard = await ensureTargetAccountManageable({
    access: resolved.access,
    accountId,
    institutionId
  });
  if (!targetGuard.ok) return targetGuard;

  const query = schema.hasOverrideInstitutionColumn
    ? `SELECT
         p.permission_code,
         UPPER(o.effect) AS effect,
         o.reason,
         CASE WHEN o.valid_from IS NULL THEN NULL ELSE to_char(o.valid_from, 'YYYY-MM-DD"T"HH24:MI:SSOF') END AS valid_from,
         CASE WHEN o.valid_until IS NULL THEN NULL ELSE to_char(o.valid_until, 'YYYY-MM-DD"T"HH24:MI:SSOF') END AS valid_until
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
         AND (o.institution_id IS NULL OR o.institution_id = $2::uuid)
       ORDER BY p.permission_code ASC`
    : `SELECT
         p.permission_code,
         UPPER(o.effect) AS effect,
         o.reason,
         CASE WHEN o.valid_from IS NULL THEN NULL ELSE to_char(o.valid_from, 'YYYY-MM-DD"T"HH24:MI:SSOF') END AS valid_from,
         CASE WHEN o.valid_until IS NULL THEN NULL ELSE to_char(o.valid_until, 'YYYY-MM-DD"T"HH24:MI:SSOF') END AS valid_until
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
       ORDER BY p.permission_code ASC`;

  const out = await db.query(query, schema.hasOverrideInstitutionColumn ? [accountId, institutionId] : [accountId]);

  return {
    ok: true,
    institutionId,
    accountId,
    overrides: (out.rows as OverrideRow[]).map((row) => ({
      permissionCode: normalizePermissionCode(row.permission_code),
      effect: String(row.effect || 'ALLOW') === 'REVOKE' ? 'REVOKE' : 'ALLOW',
      reason: row.reason ? String(row.reason) : null,
      validFrom: row.valid_from ? String(row.valid_from) : null,
      validUntil: row.valid_until ? String(row.valid_until) : null
    }))
  };
}

type AccessPreviewRow = {
  permissionCode: string;
  permissionName: string;
  moduleCode: string;
  roleAllowed: boolean;
  institutionOverride: 'ALLOW' | 'REVOKE' | null;
  userOverride: 'ALLOW' | 'REVOKE' | null;
  finalAllowed: boolean;
  source: 'ROLE_GLOBAL' | 'ROLE_INSTITUTION' | 'USER_OVERRIDE';
};

export async function getAccountAccessPreview(input: {
  token: string;
  accountId: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      accountId: string;
      roles: string[];
      preview: AccessPreviewRow[];
    }
  | { ok: false; error: string }
> {
  await ensureSchema();
  const accountId = String(input.accountId || '').trim();
  if (!accountId) return { ok: false, error: 'accountId is required' };

  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageRbac(resolved.access, 'functionality.override')) return { ok: false, error: 'Not allowed to view account access preview' };

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_ACCOUNT_PREVIEW_SCOPE_OVERRIDE',
    auditPayload: { operation: 'getAccountAccessPreview' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const targetGuard = await ensureTargetAccountManageable({
    access: resolved.access,
    accountId,
    institutionId
  });
  if (!targetGuard.ok) return targetGuard;

  const rolesResult = await db.query(
    `SELECT DISTINCT r.role_code
     FROM auth_profiles ap
     JOIN auth_profile_roles pr
       ON pr.profile_id = ap.id
      AND pr.is_active = TRUE
     JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE ap.account_id = $1::uuid
       AND ap.institution_id = $2::uuid
       AND ap.is_active = TRUE
     ORDER BY r.role_code ASC`,
    [accountId, institutionId]
  );
  const roles = uniqueSorted((rolesResult.rows as Array<{ role_code?: string }>).map((r) => normalizeRoleCode(r.role_code)));

  const permissionResult = await db.query(
    `SELECT id::text AS id, permission_code, permission_name, module_code
     FROM rbac_permissions
     WHERE is_active = TRUE
     ORDER BY module_code ASC, permission_code ASC`
  );

  const roleMatrixResult = await db.query(
    `SELECT
       p.permission_code,
       COUNT(rp.id) FILTER (WHERE rp.id IS NOT NULL) AS global_count,
       COUNT(irp.id) FILTER (WHERE irp.id IS NOT NULL AND irp.is_allowed = TRUE) AS inst_allow_count,
       COUNT(irp.id) FILTER (WHERE irp.id IS NOT NULL AND irp.is_allowed = FALSE) AS inst_revoke_count
     FROM rbac_permissions p
     LEFT JOIN auth_profiles ap
       ON ap.account_id = $1::uuid
      AND ap.institution_id = $2::uuid
      AND ap.is_active = TRUE
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = ap.id
      AND pr.is_active = TRUE
     LEFT JOIN rbac_role_permissions rp
       ON rp.role_id = pr.role_id
      AND rp.permission_id = p.id
      AND rp.is_active = TRUE
     LEFT JOIN rbac_institution_role_permissions irp
       ON irp.role_id = pr.role_id
      AND irp.permission_id = p.id
      AND irp.institution_id = $2::uuid
      AND irp.is_active = TRUE
     WHERE p.is_active = TRUE
     GROUP BY p.permission_code`,
    [accountId, institutionId]
  );

  const roleMatrixByPermission = new Map(
    (roleMatrixResult.rows as Array<{ permission_code?: string; global_count?: string; inst_allow_count?: string; inst_revoke_count?: string }>).map((row) => [
      normalizePermissionCode(row.permission_code),
      {
        globalCount: Number(row.global_count || 0),
        instAllowCount: Number(row.inst_allow_count || 0),
        instRevokeCount: Number(row.inst_revoke_count || 0)
      }
    ])
  );

  const overrideQuery = schema.hasOverrideInstitutionColumn
    ? `SELECT p.permission_code, UPPER(o.effect) AS effect
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
         AND (o.institution_id IS NULL OR o.institution_id = $2::uuid)
         AND (o.valid_from IS NULL OR o.valid_from <= NOW())
         AND (o.valid_until IS NULL OR o.valid_until >= NOW())`
    : `SELECT p.permission_code, UPPER(o.effect) AS effect
       FROM auth_account_permission_overrides o
       JOIN rbac_permissions p ON p.id = o.permission_id
       WHERE o.account_id = $1::uuid
         AND p.is_active = TRUE
         AND (o.valid_from IS NULL OR o.valid_from <= NOW())
         AND (o.valid_until IS NULL OR o.valid_until >= NOW())`;
  const overrideResult = await db.query(overrideQuery, schema.hasOverrideInstitutionColumn ? [accountId, institutionId] : [accountId]);
  const userOverrideByPermission = new Map<string, 'ALLOW' | 'REVOKE'>(
    (overrideResult.rows as Array<{ permission_code?: string; effect?: string }>).map((row) => [
      normalizePermissionCode(row.permission_code),
      String(row.effect || '').toUpperCase() === 'REVOKE' ? 'REVOKE' : 'ALLOW'
    ])
  );

  const preview: AccessPreviewRow[] = (permissionResult.rows as Array<{ permission_code?: string; permission_name?: string; module_code?: string }>).map((row) => {
    const permissionCode = normalizePermissionCode(row.permission_code);
    const matrix = roleMatrixByPermission.get(permissionCode) || { globalCount: 0, instAllowCount: 0, instRevokeCount: 0 };
    const userOverride = userOverrideByPermission.get(permissionCode) || null;
    const institutionOverride =
      matrix.instAllowCount > 0 ? 'ALLOW' : matrix.instRevokeCount > 0 ? 'REVOKE' : null;
    const roleAllowed = matrix.instAllowCount > 0 ? true : matrix.instRevokeCount > 0 ? false : matrix.globalCount > 0;
    const finalAllowed = userOverride ? userOverride === 'ALLOW' : roleAllowed;
    const source = userOverride
      ? ('USER_OVERRIDE' as const)
      : institutionOverride
        ? ('ROLE_INSTITUTION' as const)
        : ('ROLE_GLOBAL' as const);
    return {
      permissionCode,
      permissionName: String(row.permission_name || row.permission_code || ''),
      moduleCode: normalizeModuleCode(row.module_code),
      roleAllowed,
      institutionOverride,
      userOverride,
      finalAllowed,
      source
    };
  });

  return {
    ok: true,
    institutionId,
    accountId,
    roles,
    preview
  };
}

export async function upsertAccountPermissionOverride(input: {
  token: string;
  accountId: string;
  permissionCode: string;
  effect: 'ALLOW' | 'REVOKE';
  targetInstitutionId?: string;
  reason?: string;
  validFrom?: string | null;
  validUntil?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  const accountId = String(input.accountId || '').trim();
  const permissionCode = normalizePermissionCode(input.permissionCode);
  if (!accountId || !permissionCode) return { ok: false, error: 'accountId and permissionCode are required' };

  const resolved = await resolveAccess({
    token: input.token,
    targetInstitutionId: input.targetInstitutionId
  });
  if (!resolved.ok) return resolved;
  if (!canManageRbac(resolved.access, 'functionality.override')) return { ok: false, error: 'Not allowed to manage account overrides' };

  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_ACCOUNT_OVERRIDE_UPSERT_SCOPE_OVERRIDE',
    auditPayload: { operation: 'upsertAccountPermissionOverride' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const targetGuard = await ensureTargetAccountManageable({
    access: resolved.access,
    accountId,
    institutionId
  });
  if (!targetGuard.ok) return targetGuard;
  const effect = String(input.effect || 'ALLOW').toUpperCase() === 'REVOKE' ? 'REVOKE' : 'ALLOW';

  const permissionResult = await db.query(
    `SELECT id FROM rbac_permissions WHERE permission_code = $1 AND is_active = TRUE LIMIT 1`,
    [permissionCode]
  );
  if (!permissionResult.rowCount) return { ok: false, error: 'Unknown permissionCode' };

  const scopeDelete = schema.hasOverrideInstitutionColumn
    ? `DELETE FROM auth_account_permission_overrides
       WHERE account_id = $1::uuid
         AND permission_id = $2::uuid
         AND COALESCE(institution_id::text, '') = COALESCE($3::text, '')`
    : `DELETE FROM auth_account_permission_overrides
       WHERE account_id = $1::uuid
         AND permission_id = $2::uuid`;
  await db.query(scopeDelete, schema.hasOverrideInstitutionColumn
    ? [accountId, String(permissionResult.rows[0].id), institutionId]
    : [accountId, String(permissionResult.rows[0].id)]
  );

  const insertSql = schema.hasOverrideInstitutionColumn
    ? `INSERT INTO auth_account_permission_overrides
         (account_id, institution_id, permission_id, effect, reason, valid_from, valid_until, created_by, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, NULLIF($6, '')::timestamptz, NULLIF($7, '')::timestamptz, $8::uuid, NOW(), NOW())`
    : `INSERT INTO auth_account_permission_overrides
         (account_id, permission_id, effect, reason, valid_from, valid_until, created_by, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3, $4, NULLIF($5, '')::timestamptz, NULLIF($6, '')::timestamptz, $7::uuid, NOW(), NOW())`;

  const params = schema.hasOverrideInstitutionColumn
    ? [
        accountId,
        institutionId,
        String(permissionResult.rows[0].id),
        effect,
        String(input.reason || '').trim() || null,
        String(input.validFrom || '').trim(),
        String(input.validUntil || '').trim(),
        resolved.access.accountId
      ]
    : [
        accountId,
        String(permissionResult.rows[0].id),
        effect,
        String(input.reason || '').trim() || null,
        String(input.validFrom || '').trim(),
        String(input.validUntil || '').trim(),
        resolved.access.accountId
      ];

  await db.query(insertSql, params);
  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'USER_PERMISSION_OVERRIDE_UPSERT',
    payload: {
      institutionId,
      accountId,
      permissionCode,
      effect,
      validFrom: String(input.validFrom || '').trim() || null,
      validUntil: String(input.validUntil || '').trim() || null
    }
  });
  return { ok: true };
}

export async function listCapabilityRegistry(input: {
  token: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      capabilities: Array<{
        capabilityId: string;
        capabilityCode: string;
        capabilityName: string;
        moduleCode: string;
        description: string;
        allowInstitutionOverride: boolean;
        sortOrder: number;
        isActive: boolean;
        mappedFeatures: Array<{ permissionCode: string; permissionName: string; moduleCode: string }>;
      }>;
    }
  | { ok: false; error: string }
> {
  await ensureSchema();
  if (!schema.hasProductCapabilities) return { ok: false, error: 'Capability catalog is not available in this database.' };
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  const canManage = canManageSoftware(resolved.access);
  if (!canManage) return { ok: false, error: 'Not allowed to access capability registry' };

  const capsResult = await db.query(
    `SELECT id, feature_code, feature_name, module_code, description,
            allow_institution_override, sort_order, is_active
     FROM product_capabilities
     ORDER BY module_code ASC, sort_order ASC, feature_code ASC`
  );
  const mapRows = schema.hasCapabilityPermissionMap
    ? (
        await db.query(
          `SELECT
             c.id AS capability_id,
             p.permission_code,
             p.permission_name,
             COALESCE(p.module_code, 'GENERAL') AS module_code
           FROM capability_permission_map m
           JOIN product_capabilities c ON c.id = m.capability_id
           JOIN rbac_permissions p ON p.id = m.permission_id
           WHERE m.is_active = TRUE
             AND p.is_active = TRUE
           ORDER BY p.permission_code ASC`
        )
      ).rows as Array<{ capability_id: string; permission_code: string; permission_name: string | null; module_code: string | null }>
    : [];

  const mappedByCap = new Map<string, Array<{ permissionCode: string; permissionName: string; moduleCode: string }>>();
  mapRows.forEach((row) => {
    const capId = String(row.capability_id || '').trim();
    if (!capId) return;
    const bucket = mappedByCap.get(capId) || [];
    bucket.push({
      permissionCode: normalizePermissionCode(row.permission_code),
      permissionName: String(row.permission_name || row.permission_code || '').trim(),
      moduleCode: normalizeModuleCode(row.module_code)
    });
    mappedByCap.set(capId, bucket);
  });

  const capabilities = (capsResult.rows as CapabilityRegistryRow[]).map((row) => ({
    capabilityId: String(row.id || '').trim(),
    capabilityCode: String(row.feature_code || '').trim().toUpperCase(),
    capabilityName: String(row.feature_name || row.feature_code || '').trim(),
    moduleCode: normalizeModuleCode(row.module_code),
    description: String(row.description || '').trim(),
    allowInstitutionOverride: row.allow_institution_override == null ? true : Boolean(row.allow_institution_override),
    sortOrder: Number(row.sort_order || 100),
    isActive: row.is_active == null ? true : Boolean(row.is_active),
    mappedFeatures: (mappedByCap.get(String(row.id || '').trim()) || []).sort((a, b) => a.permissionCode.localeCompare(b.permissionCode))
  }));

  return { ok: true, canManage, capabilities };
}

export async function upsertCapabilityRegistry(input: {
  token: string;
  capabilityCode: string;
  capabilityName: string;
  moduleCode: string;
  description?: string;
  allowInstitutionOverride: boolean;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  if (!schema.hasProductCapabilities) return { ok: false, error: 'Capability catalog is not available in this database.' };
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) return { ok: false, error: 'Not allowed to manage capability registry' };

  const capabilityCode = String(input.capabilityCode || '').trim().toUpperCase();
  const capabilityName = String(input.capabilityName || '').trim();
  if (!capabilityCode || !capabilityName) return { ok: false, error: 'capabilityCode and capabilityName are required' };

  await db.query(
    `INSERT INTO product_capabilities
      (feature_code, feature_name, module_code, description, allow_institution_override, sort_order, is_active, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, TRUE), NOW())
     ON CONFLICT (feature_code)
     DO UPDATE SET
       feature_name = EXCLUDED.feature_name,
       module_code = EXCLUDED.module_code,
       description = EXCLUDED.description,
       allow_institution_override = EXCLUDED.allow_institution_override,
       sort_order = EXCLUDED.sort_order,
       is_active = COALESCE(EXCLUDED.is_active, product_capabilities.is_active),
       updated_at = NOW()`,
    [
      capabilityCode,
      capabilityName,
      normalizeModuleCode(input.moduleCode),
      String(input.description || '').trim() || null,
      Boolean(input.allowInstitutionOverride),
      Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 100,
      input.isActive == null ? null : Boolean(input.isActive)
    ]
  );

  await db.query(
    `INSERT INTO feature_flags
      (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
     VALUES ($1, 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW())
     ON CONFLICT DO NOTHING`,
    [capabilityCode]
  );

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_REGISTRY_UPSERT',
    payload: { capabilityCode, moduleCode: normalizeModuleCode(input.moduleCode) }
  });
  return { ok: true };
}

export async function upsertCapabilityFeatureMapping(input: {
  token: string;
  capabilityCode: string;
  permissionCode: string;
  permissionName?: string;
  permissionModuleCode?: string;
  isActive: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureSchema();
  if (!schema.hasProductCapabilities || !schema.hasCapabilityPermissionMap) {
    return { ok: false, error: 'Capability feature mapping is not available in this database.' };
  }
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) return { ok: false, error: 'Not allowed to manage capability features' };

  const capabilityCode = String(input.capabilityCode || '').trim().toUpperCase();
  const permissionCode = normalizePermissionCode(input.permissionCode);
  if (!capabilityCode || !permissionCode) return { ok: false, error: 'capabilityCode and permissionCode are required' };

  const capResult = await db.query(
    `SELECT id FROM product_capabilities WHERE feature_code = $1 LIMIT 1`,
    [capabilityCode]
  );
  if (!capResult.rowCount) return { ok: false, error: 'Unknown capabilityCode' };
  const capabilityId = String(capResult.rows[0].id);

  let permissionId = '';
  const permissionResult = await db.query(
    `SELECT id FROM rbac_permissions WHERE permission_code = $1 LIMIT 1`,
    [permissionCode]
  );
  if (permissionResult.rowCount) {
    permissionId = String(permissionResult.rows[0].id || '');
    await db.query(`UPDATE rbac_permissions SET is_active = TRUE, updated_at = NOW() WHERE id = $1::uuid`, [permissionId]);
  } else {
    if (!String(input.permissionName || '').trim()) return { ok: false, error: 'permissionName is required for a new permission code' };
    const created = await db.query(
      `INSERT INTO rbac_permissions
        (permission_code, permission_name, module_code, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, TRUE, NOW(), NOW())
       RETURNING id`,
      [permissionCode, String(input.permissionName || '').trim(), normalizeModuleCode(input.permissionModuleCode || 'GENERAL')]
    );
    permissionId = String(created.rows[0].id || '');
  }
  if (!permissionId) return { ok: false, error: 'Failed to resolve permission id' };

  await db.query(
    `INSERT INTO capability_permission_map
      (capability_id, permission_id, is_active, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, NOW(), NOW())
     ON CONFLICT (capability_id, permission_id)
     DO UPDATE SET is_active = EXCLUDED.is_active, updated_at = NOW()`,
    [capabilityId, permissionId, Boolean(input.isActive)]
  );

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_FEATURE_MAPPING_UPSERT',
    payload: { capabilityCode, permissionCode, isActive: Boolean(input.isActive) }
  });
  return { ok: true };
}

export async function listCapabilityDependencies(input: {
  token: string;
  capabilityCode?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      dependencies: Array<{
        dependencyId: string;
        sourceCapabilityCode: string;
        sourceCapabilityName: string;
        dependsOnCapabilityCode: string;
        dependsOnCapabilityName: string;
        dependencyType: 'HARD' | 'SOFT';
        isActive: boolean;
      }>;
    }
  | AccessControlError
> {
  await ensureSchema();
  if (!schema.hasProductCapabilities || !schema.hasCapabilityDependencies) {
    return asAccessControlError('Capability dependency catalog is not available in this database.');
  }
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  const canManage = canManageSoftware(resolved.access);
  if (!canManage) return asAccessControlError('Not allowed to access capability dependencies');

  const wantedCode = String(input.capabilityCode || '').trim().toUpperCase();
  const params: unknown[] = [];
  const where: string[] = ['d.is_active = TRUE', 'sc.is_active = TRUE', 'dc.is_active = TRUE'];
  if (wantedCode) {
    params.push(wantedCode);
    where.push(`(UPPER(sc.feature_code) = $${params.length} OR UPPER(dc.feature_code) = $${params.length})`);
  }
  const rows = (
    await db.query(
      `SELECT
         d.id::text AS dependency_id,
         sc.feature_code AS source_capability_code,
         sc.feature_name AS source_capability_name,
         dc.feature_code AS depends_on_capability_code,
         dc.feature_name AS depends_on_capability_name,
         UPPER(d.dependency_type)::text AS dependency_type,
         d.is_active
       FROM capability_dependencies d
       JOIN product_capabilities sc ON sc.id = d.source_capability_id
       JOIN product_capabilities dc ON dc.id = d.depends_on_capability_id
       WHERE ${where.join(' AND ')}
       ORDER BY sc.feature_code ASC, d.dependency_type ASC, dc.feature_code ASC`,
      params
    )
  ).rows as Array<{
    dependency_id?: string;
    source_capability_code?: string;
    source_capability_name?: string | null;
    depends_on_capability_code?: string;
    depends_on_capability_name?: string | null;
    dependency_type?: string | null;
    is_active?: boolean | null;
  }>;

  return {
    ok: true,
    canManage,
    dependencies: rows.map((row) => ({
      dependencyId: String(row.dependency_id || ''),
      sourceCapabilityCode: String(row.source_capability_code || '').trim().toUpperCase(),
      sourceCapabilityName: String(row.source_capability_name || row.source_capability_code || '').trim(),
      dependsOnCapabilityCode: String(row.depends_on_capability_code || '').trim().toUpperCase(),
      dependsOnCapabilityName: String(row.depends_on_capability_name || row.depends_on_capability_code || '').trim(),
      dependencyType: String(row.dependency_type || 'HARD').toUpperCase() === 'SOFT' ? 'SOFT' : 'HARD',
      isActive: row.is_active == null ? true : Boolean(row.is_active)
    }))
  };
}

export async function upsertCapabilityDependency(input: {
  token: string;
  dependencyId?: string;
  sourceCapabilityCode: string;
  dependsOnCapabilityCode: string;
  dependencyType: 'HARD' | 'SOFT';
  isActive?: boolean;
}): Promise<{ ok: true; dependencyId: string } | AccessControlError> {
  await ensureSchema();
  if (!schema.hasProductCapabilities || !schema.hasCapabilityDependencies) {
    return asAccessControlError('Capability dependency catalog is not available in this database.');
  }
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) return asAccessControlError('Not allowed to manage capability dependencies');

  const sourceCode = String(input.sourceCapabilityCode || '').trim().toUpperCase();
  const dependsOnCode = String(input.dependsOnCapabilityCode || '').trim().toUpperCase();
  const dependencyType = String(input.dependencyType || '').trim().toUpperCase() === 'SOFT' ? 'SOFT' : 'HARD';
  if (!sourceCode || !dependsOnCode) return asAccessControlError('sourceCapabilityCode and dependsOnCapabilityCode are required');
  if (sourceCode === dependsOnCode) return asAccessControlError('Capability cannot depend on itself');

  const capRows = (
    await db.query(
      `SELECT id::text AS id, feature_code
       FROM product_capabilities
       WHERE feature_code IN ($1, $2)
         AND is_active = TRUE`,
      [sourceCode, dependsOnCode]
    )
  ).rows as Array<{ id?: string; feature_code?: string }>;
  const sourceId = String(capRows.find((r) => String(r.feature_code || '').toUpperCase() === sourceCode)?.id || '');
  const dependsOnId = String(capRows.find((r) => String(r.feature_code || '').toUpperCase() === dependsOnCode)?.id || '');
  if (!sourceId || !dependsOnId) return asAccessControlError('One or both capabilities do not exist');

  let dependencyId = String(input.dependencyId || '').trim();
  if (dependencyId) {
    const updated = await db.query(
      `UPDATE capability_dependencies
       SET source_capability_id = $2::uuid,
           depends_on_capability_id = $3::uuid,
           dependency_type = $4,
           is_active = COALESCE($5, is_active),
           updated_at = NOW()
       WHERE id = $1::uuid
       RETURNING id::text`,
      [dependencyId, sourceId, dependsOnId, dependencyType, input.isActive == null ? null : Boolean(input.isActive)]
    );
    if (!updated.rowCount) return asAccessControlError('Dependency id not found');
    dependencyId = String(updated.rows[0].id || dependencyId);
  } else {
    const inserted = await db.query(
      `INSERT INTO capability_dependencies
        (source_capability_id, depends_on_capability_id, dependency_type, is_active, created_by_account_id, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3, COALESCE($4, TRUE), $5::uuid, NOW(), NOW())
       ON CONFLICT (source_capability_id, depends_on_capability_id)
       DO UPDATE SET
         dependency_type = EXCLUDED.dependency_type,
         is_active = COALESCE(EXCLUDED.is_active, capability_dependencies.is_active),
         updated_at = NOW()
       RETURNING id::text`,
      [sourceId, dependsOnId, dependencyType, input.isActive == null ? null : Boolean(input.isActive), resolved.access.accountId]
    );
    dependencyId = String(inserted.rows[0].id || '');
  }

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_DEPENDENCY_UPSERT',
    payload: {
      dependencyId,
      sourceCapabilityCode: sourceCode,
      dependsOnCapabilityCode: dependsOnCode,
      dependencyType,
      isActive: input.isActive == null ? true : Boolean(input.isActive)
    }
  });
  return { ok: true, dependencyId };
}

export async function deleteCapabilityDependency(input: {
  token: string;
  dependencyId: string;
}): Promise<{ ok: true } | AccessControlError> {
  await ensureSchema();
  if (!schema.hasProductCapabilities || !schema.hasCapabilityDependencies) {
    return asAccessControlError('Capability dependency catalog is not available in this database.');
  }
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) return asAccessControlError('Not allowed to manage capability dependencies');
  const dependencyId = String(input.dependencyId || '').trim();
  if (!dependencyId) return asAccessControlError('dependencyId is required');

  const out = await db.query(
    `UPDATE capability_dependencies
     SET is_active = FALSE,
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [dependencyId]
  );
  if (!out.rowCount) return asAccessControlError('Dependency id not found');

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_DEPENDENCY_DELETED',
    payload: { dependencyId }
  });
  return { ok: true };
}

export async function getCapabilityDependencyHealth(input: {
  token: string;
  capabilityCode: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      capabilityCode: string;
      capabilityName: string;
      isCoreCapability: boolean;
      effectiveEnabled: boolean;
      dependencies: Array<{ capabilityCode: string; capabilityName: string; dependencyType: 'HARD' | 'SOFT'; isEnabled: boolean }>;
      dependents: Array<{ capabilityCode: string; capabilityName: string; dependencyType: 'HARD' | 'SOFT'; isEnabled: boolean }>;
      hardDependenciesHealthy: boolean;
      hardDependentsBlockingDisable: boolean;
    }
  | AccessControlError
> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token, targetInstitutionId: input.targetInstitutionId });
  if (!resolved.ok) return resolved;
  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_CAPABILITY_DEPENDENCY_HEALTH_SCOPE_OVERRIDE',
    auditPayload: { operation: 'getCapabilityDependencyHealth' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const capabilityCode = String(input.capabilityCode || '').trim().toUpperCase();
  if (!capabilityCode) return asAccessControlError('capabilityCode is required');

  const states = await fetchEffectiveCapabilityStates(institutionId);
  const current = states.get(capabilityCode);
  if (!current) return asAccessControlError('Unknown capability code');
  const dependencies = await fetchActiveCapabilityDependencies();

  const inDeps: Array<{ capabilityCode: string; capabilityName: string; dependencyType: 'HARD' | 'SOFT'; isEnabled: boolean }> = dependencies
    .filter((row) => String(row.source_capability_code || '').trim().toUpperCase() === capabilityCode)
    .map((row) => {
      const code = String(row.depends_on_capability_code || '').trim().toUpperCase();
      const depState = states.get(code);
      const dependencyType: 'HARD' | 'SOFT' = String(row.dependency_type || 'HARD').toUpperCase() === 'SOFT' ? 'SOFT' : 'HARD';
      return {
        capabilityCode: code,
        capabilityName: String(row.depends_on_capability_name || code),
        dependencyType,
        isEnabled: Boolean(depState?.effectiveEnabled)
      };
    });

  const outDeps: Array<{ capabilityCode: string; capabilityName: string; dependencyType: 'HARD' | 'SOFT'; isEnabled: boolean }> = dependencies
    .filter((row) => String(row.depends_on_capability_code || '').trim().toUpperCase() === capabilityCode)
    .map((row) => {
      const code = String(row.source_capability_code || '').trim().toUpperCase();
      const depState = states.get(code);
      const dependencyType: 'HARD' | 'SOFT' = String(row.dependency_type || 'HARD').toUpperCase() === 'SOFT' ? 'SOFT' : 'HARD';
      return {
        capabilityCode: code,
        capabilityName: String(row.source_capability_name || code),
        dependencyType,
        isEnabled: Boolean(depState?.effectiveEnabled)
      };
    });

  return {
    ok: true,
    institutionId,
    capabilityCode,
    capabilityName: current.featureName,
    isCoreCapability: current.isCoreCapability,
    effectiveEnabled: current.effectiveEnabled,
    dependencies: inDeps,
    dependents: outDeps,
    hardDependenciesHealthy: inDeps.filter((x) => x.dependencyType === 'HARD').every((x) => x.isEnabled),
    hardDependentsBlockingDisable: outDeps.filter((x) => x.dependencyType === 'HARD').some((x) => x.isEnabled)
  };
}

export async function listEffectiveCapabilities(input: {
  token: string;
  targetInstitutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      roleCode: string;
      capabilities: Array<{
        featureCode: string;
        featureName: string;
        moduleCode: string;
        isCoreCapability: boolean;
        productEnabled: boolean;
        institutionEnabled: boolean | null;
        effectiveEnabled: boolean;
        source: 'PRODUCT' | 'INSTITUTION';
        hardDependencies: string[];
        unmetHardDependencies: string[];
      }>;
    }
  | AccessControlError
> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token, targetInstitutionId: input.targetInstitutionId });
  if (!resolved.ok) return resolved;
  const scoped = await resolveScopedInstitution({
    access: resolved.access,
    requestedInstitutionId: input.targetInstitutionId,
    allowCompanyOverride: true,
    auditEventCode: 'ACCESS_EFFECTIVE_CAPABILITIES_SCOPE_OVERRIDE',
    auditPayload: { operation: 'listEffectiveCapabilities' }
  });
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;

  const states = await fetchEffectiveCapabilityStates(institutionId);
  const dependencies = await fetchActiveCapabilityDependencies();
  const depsBySource = new Map<string, string[]>();
  dependencies.forEach((row) => {
    if (String(row.dependency_type || '').toUpperCase() !== 'HARD') return;
    const sourceCode = String(row.source_capability_code || '').trim().toUpperCase();
    const depCode = String(row.depends_on_capability_code || '').trim().toUpperCase();
    if (!sourceCode || !depCode) return;
    const bucket = depsBySource.get(sourceCode) || [];
    bucket.push(depCode);
    depsBySource.set(sourceCode, bucket);
  });

  const capabilities = Array.from(states.values())
    .map((row) => {
      const hardDependencies = uniqueSorted(depsBySource.get(row.featureCode) || []);
      const unmetHardDependencies = hardDependencies.filter((depCode) => !Boolean(states.get(depCode)?.effectiveEnabled));
      return {
        featureCode: row.featureCode,
        featureName: row.featureName,
        moduleCode: row.moduleCode,
        isCoreCapability: row.isCoreCapability,
        productEnabled: row.productEnabled,
        institutionEnabled: row.institutionEnabled,
        effectiveEnabled: row.effectiveEnabled && unmetHardDependencies.length === 0,
        source: row.source,
        hardDependencies,
        unmetHardDependencies
      };
    })
    .sort((a, b) => a.featureCode.localeCompare(b.featureCode));

  return {
    ok: true,
    institutionId,
    roleCode: resolved.access.roleCode,
    capabilities
  };
}

export async function listCapabilityPlanMappings(input: {
  token: string;
  planCode?: string;
}): Promise<
  | {
      ok: true;
      mappings: Array<{
        id: string;
        planCode: string;
        capabilityId: string;
        capabilityCode: string;
        capabilityName: string;
        defaultEnabled: boolean;
        isActive: boolean;
        createdAt: string;
        updatedAt: string;
      }>;
    }
  | AccessControlError
> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) {
    return asAccessControlError('Not allowed to view plan mappings', 'UNAUTHORIZED');
  }
  if (!schema.hasCapabilityPlanMappings || !schema.hasProductCapabilities) {
    return { ok: true, mappings: [] };
  }
  const planCode = String(input.planCode || '')
    .trim()
    .toUpperCase();

  const rows = (
    await db.query(
      `SELECT
         m.id::text AS id,
         m.plan_code,
         m.capability_id::text AS capability_id,
         c.feature_code,
         c.feature_name,
         m.default_enabled,
         m.is_active,
         m.created_at,
         m.updated_at
       FROM software_capability_plan_mappings m
       JOIN product_capabilities c ON c.id = m.capability_id
       WHERE m.is_active = TRUE
         AND ($1::text = '' OR m.plan_code = $1::text)
       ORDER BY m.plan_code ASC, c.feature_code ASC`,
      [planCode]
    )
  ).rows as Array<{
    id?: string;
    plan_code?: string;
    capability_id?: string;
    feature_code?: string;
    feature_name?: string;
    default_enabled?: boolean;
    is_active?: boolean;
    created_at?: string;
    updated_at?: string;
  }>;

  return {
    ok: true,
    mappings: rows.map((row) => ({
      id: String(row.id || ''),
      planCode: String(row.plan_code || '').trim().toUpperCase(),
      capabilityId: String(row.capability_id || ''),
      capabilityCode: String(row.feature_code || '').trim().toUpperCase(),
      capabilityName: String(row.feature_name || row.feature_code || '').trim(),
      defaultEnabled: Boolean(row.default_enabled),
      isActive: row.is_active == null ? true : Boolean(row.is_active),
      createdAt: String(row.created_at || ''),
      updatedAt: String(row.updated_at || '')
    }))
  };
}

export async function upsertCapabilityPlanMapping(input: {
  token: string;
  planCode: string;
  capabilityCode: string;
  defaultEnabled: boolean;
  isActive?: boolean;
}): Promise<
  | {
      ok: true;
      mapping: {
        id: string;
        planCode: string;
        capabilityCode: string;
        defaultEnabled: boolean;
        isActive: boolean;
      };
    }
  | AccessControlError
> {
  await ensureSchema();
  const resolved = await resolveAccess({ token: input.token });
  if (!resolved.ok) return resolved;
  if (!canManageSoftware(resolved.access)) {
    return asAccessControlError('Not allowed to manage plan mappings', 'UNAUTHORIZED');
  }
  if (!schema.hasCapabilityPlanMappings || !schema.hasProductCapabilities) {
    return asAccessControlError('Plan mapping table is not available', 'PLAN_MAPPING_SCHEMA_MISSING');
  }

  const planCode = String(input.planCode || '')
    .trim()
    .toUpperCase();
  const capabilityCode = String(input.capabilityCode || '')
    .trim()
    .toUpperCase();
  if (!planCode) return asAccessControlError('planCode is required', 'INVALID_PLAN_CODE');
  if (planCode==='PILOT_MVP_V1') return asAccessControlError('The pilot scope is frozen. Use a versioned migration.', 'INVALID_PLAN_CODE');
  if (!capabilityCode) return asAccessControlError('capabilityCode is required', 'INVALID_CAPABILITY_CODE');

  const capabilityRow = (
    await db.query(
      `SELECT id::text AS id
       FROM product_capabilities
       WHERE feature_code = $1::text
         AND is_active = TRUE
       LIMIT 1`,
      [capabilityCode]
    )
  ).rows[0] as { id?: string } | undefined;
  if (!capabilityRow?.id) {
    return asAccessControlError('Capability not found', 'CAPABILITY_NOT_FOUND', { capabilityCode });
  }

  const saved = (
    await db.query(
      `INSERT INTO software_capability_plan_mappings
         (plan_code, capability_id, default_enabled, is_active, created_at, updated_at)
       VALUES ($1::text, $2::uuid, $3::boolean, $4::boolean, NOW(), NOW())
       ON CONFLICT (plan_code, capability_id)
       DO UPDATE SET
         default_enabled = EXCLUDED.default_enabled,
         is_active = EXCLUDED.is_active,
         updated_at = NOW()
       RETURNING id::text AS id, plan_code, default_enabled, is_active`,
      [planCode, capabilityRow.id, Boolean(input.defaultEnabled), input.isActive == null ? true : Boolean(input.isActive)]
    )
  ).rows[0] as { id?: string; plan_code?: string; default_enabled?: boolean; is_active?: boolean };

  await writeAccessAudit({
    access: resolved.access,
    eventCode: 'CAPABILITY_PLAN_MAPPING_UPSERT',
    eventStatus: 'SUCCESS',
    payload: {
      planCode,
      capabilityCode,
      defaultEnabled: Boolean(saved.default_enabled),
      isActive: saved.is_active == null ? true : Boolean(saved.is_active)
    }
  });

  return {
    ok: true,
    mapping: {
      id: String(saved.id || ''),
      planCode: String(saved.plan_code || planCode).trim().toUpperCase(),
      capabilityCode,
      defaultEnabled: Boolean(saved.default_enabled),
      isActive: saved.is_active == null ? true : Boolean(saved.is_active)
    }
  };
}
