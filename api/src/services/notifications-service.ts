import { db } from '../db.js';
import { getAuthContext } from './auth-service.js';

type PolicyMode = 'INHERIT' | 'MANDATORY_ON' | 'MANDATORY_OFF' | 'USER_CONTROLLED';

type NotificationCatalogRow = {
  notification_code: string;
  notification_name: string;
  description: string | null;
  feature_code: string;
  default_enabled: boolean;
  default_user_editable: boolean;
  sort_order: number;
};

type PolicyRow = {
  notification_code: string;
  role_code: string;
  policy_mode: PolicyMode;
  default_enabled_override: boolean | null;
};

type FeatureFlagRow = {
  feature_code: string;
  scope_type: 'PRODUCT' | 'INSTITUTION' | 'CAMPUS';
  scope_ref_id: string | null;
  is_enabled: boolean;
};

type PrefRow = {
  notification_code: string;
  is_enabled: boolean;
};

type ResolvedPreference = {
  notificationCode: string;
  notificationName: string;
  description: string;
  featureCode: string;
  featureEnabled: boolean;
  enabled: boolean;
  isEditable: boolean;
  lockReason: string | null;
  source: 'SOFTWARE' | 'INSTITUTION' | 'USER' | 'FEATURE_FLAG';
};

type ActiveContext = {
  accountId: string;
  profileId: string;
  institutionId: string;
  roleCode: string;
};

type ActiveProfileView = {
  profileId: string;
  roleCode: string;
  roleCodes: string[];
  tenantId: string;
  tenantName?: string;
  campusId: string | null;
  campusName?: string | null;
  name: string;
};

type ListResult = {
  ok: true;
  activeProfile: {
    profileId: string;
    roleCode: string;
    roleName: string;
    tenantId: string;
    tenantName?: string;
    campusId: string | null;
    campusName?: string | null;
    name: string;
  };
  preferences: ResolvedPreference[];
} | { ok: false; error: string };

function normalizeRoleCode(input: string): string {
  return String(input || '').trim().toUpperCase() || 'USER';
}

function canManageInstitutionNotificationPolicies(roleCode: string): boolean {
  const adminRoles = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);
  return adminRoles.has(normalizeRoleCode(roleCode));
}

function canManageSoftwareNotificationPolicies(roleCode: string): boolean {
  const adminRoles = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  return adminRoles.has(normalizeRoleCode(roleCode));
}

function roleDisplayName(roleCode: string): string {
  return normalizeRoleCode(roleCode)
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

async function resolveActiveContext(
  token: string
): Promise<{ ok: true; context: ActiveContext; activeProfile: ActiveProfileView } | { ok: false; error: string }> {
  const out = await getAuthContext({ token });
  if (!out.ok) return out;
  if (!out.activeProfile) return { ok: false, error: 'No active profile found' };
  return {
    ok: true,
    context: {
      accountId: out.accountId,
      profileId: out.activeProfile.profileId,
      institutionId: out.activeProfile.tenantId,
      roleCode: normalizeRoleCode(out.activeProfile.roleCode)
    },
    activeProfile: out.activeProfile as ActiveProfileView
  };
}

function choosePolicy(
  notificationCode: string,
  roleCode: string,
  rows: PolicyRow[]
): PolicyRow | null {
  const normalizedRole = normalizeRoleCode(roleCode);
  const exact = rows.find((r) => r.notification_code === notificationCode && normalizeRoleCode(r.role_code) === normalizedRole);
  if (exact) return exact;
  return rows.find((r) => r.notification_code === notificationCode && r.role_code === '*') || null;
}

function effectiveFeatureEnabled(
  featureCode: string,
  institutionId: string,
  featureRows: FeatureFlagRow[]
): boolean {
  const institutionScope = featureRows.find(
    (row) => row.feature_code === featureCode && row.scope_type === 'INSTITUTION' && row.scope_ref_id === institutionId
  );
  if (institutionScope) return Boolean(institutionScope.is_enabled);

  const productScope = featureRows.find(
    (row) => row.feature_code === featureCode && row.scope_type === 'PRODUCT' && row.scope_ref_id == null
  );
  if (productScope) return Boolean(productScope.is_enabled);

  return true;
}

function applyPolicy(
  currentEnabled: boolean,
  currentEditable: boolean,
  mode: PolicyMode,
  defaultEnabledOverride: boolean | null
): { enabled: boolean; editable: boolean } {
  if (mode === 'MANDATORY_ON') return { enabled: true, editable: false };
  if (mode === 'MANDATORY_OFF') return { enabled: false, editable: false };
  if (mode === 'USER_CONTROLLED') {
    return {
      enabled: defaultEnabledOverride == null ? currentEnabled : Boolean(defaultEnabledOverride),
      editable: true
    };
  }
  return {
    enabled: defaultEnabledOverride == null ? currentEnabled : Boolean(defaultEnabledOverride),
    editable: currentEditable
  };
}

async function fetchCatalogRows(): Promise<NotificationCatalogRow[]> {
  const result = await db.query(
    `SELECT
       notification_code,
       notification_name,
       description,
       feature_code,
       default_enabled,
       default_user_editable,
       sort_order
     FROM notification_catalog
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, notification_name ASC`
  );
  return result.rows as NotificationCatalogRow[];
}

async function fetchSoftwareRolePolicies(roleCode: string): Promise<PolicyRow[]> {
  const result = await db.query(
    `SELECT notification_code, role_code, policy_mode, default_enabled_override
     FROM notification_role_policy_defaults
     WHERE is_active = TRUE
       AND role_code IN ($1, '*')`,
    [normalizeRoleCode(roleCode)]
  );
  return result.rows as PolicyRow[];
}

async function fetchInstitutionPolicies(institutionId: string, roleCode: string): Promise<PolicyRow[]> {
  const result = await db.query(
    `SELECT notification_code, role_code, policy_mode, default_enabled_override
     FROM institution_notification_policies
     WHERE institution_id = $1
       AND is_active = TRUE
       AND role_code IN ($2, '*')`,
    [institutionId, normalizeRoleCode(roleCode)]
  );
  return result.rows as PolicyRow[];
}

async function fetchUserPreferences(profileId: string): Promise<Map<string, boolean>> {
  const result = await db.query(
    `SELECT notification_code, is_enabled
     FROM user_notification_preferences
     WHERE profile_id = $1`,
    [profileId]
  );
  return new Map((result.rows as PrefRow[]).map((row: PrefRow) => [row.notification_code, Boolean(row.is_enabled)]));
}

async function fetchFeatureFlags(featureCodes: string[], institutionId: string): Promise<FeatureFlagRow[]> {
  if (!featureCodes.length) return [];
  const result = await db.query(
    `SELECT feature_code, scope_type, scope_ref_id::text, is_enabled
     FROM feature_flags
     WHERE feature_code = ANY($1::text[])
       AND (
         (scope_type = 'PRODUCT' AND scope_ref_id IS NULL)
         OR (scope_type = 'INSTITUTION' AND scope_ref_id = $2::uuid)
       )`,
    [featureCodes, institutionId]
  );
  return result.rows as FeatureFlagRow[];
}

async function resolvePreferences(context: ActiveContext): Promise<ResolvedPreference[]> {
  const [catalogRows, softwarePolicies, institutionPolicies, userPrefs] = await Promise.all([
    fetchCatalogRows(),
    fetchSoftwareRolePolicies(context.roleCode),
    fetchInstitutionPolicies(context.institutionId, context.roleCode),
    fetchUserPreferences(context.profileId)
  ]);
  const featureCodes = Array.from(new Set(catalogRows.map((row) => row.feature_code)));
  const featureFlags = await fetchFeatureFlags(featureCodes, context.institutionId);

  return catalogRows.map((row) => {
    let enabled = Boolean(row.default_enabled);
    let editable = Boolean(row.default_user_editable);
    let source: ResolvedPreference['source'] = 'SOFTWARE';
    let lockReason: string | null = null;

    const softwarePolicy = choosePolicy(row.notification_code, context.roleCode, softwarePolicies);
    if (softwarePolicy) {
      const applied = applyPolicy(enabled, editable, softwarePolicy.policy_mode, softwarePolicy.default_enabled_override);
      enabled = applied.enabled;
      editable = applied.editable;
    }

    const institutionPolicy = choosePolicy(row.notification_code, context.roleCode, institutionPolicies);
    if (institutionPolicy) {
      const applied = applyPolicy(enabled, editable, institutionPolicy.policy_mode, institutionPolicy.default_enabled_override);
      enabled = applied.enabled;
      editable = applied.editable;
      source = 'INSTITUTION';
      if (!editable && institutionPolicy.policy_mode === 'MANDATORY_ON') {
        lockReason = 'Required by institution policy';
      } else if (!editable && institutionPolicy.policy_mode === 'MANDATORY_OFF') {
        lockReason = 'Disabled by institution policy';
      }
    } else if (softwarePolicy && !editable) {
      if (softwarePolicy.policy_mode === 'MANDATORY_ON') lockReason = 'Required by software policy';
      if (softwarePolicy.policy_mode === 'MANDATORY_OFF') lockReason = 'Disabled by software policy';
    }

    const featureEnabled = effectiveFeatureEnabled(row.feature_code, context.institutionId, featureFlags);
    if (!featureEnabled) {
      enabled = false;
      editable = false;
      lockReason = 'Disabled by feature flag';
      source = 'FEATURE_FLAG';
    } else if (editable && userPrefs.has(row.notification_code)) {
      enabled = Boolean(userPrefs.get(row.notification_code));
      source = 'USER';
    }

    return {
      notificationCode: row.notification_code,
      notificationName: row.notification_name,
      description: String(row.description || ''),
      featureCode: row.feature_code,
      featureEnabled,
      enabled,
      isEditable: editable,
      lockReason,
      source
    };
  });
}

export async function getNotificationCatalog(): Promise<{ ok: true; catalog: Array<{ notificationCode: string; notificationName: string; description: string; featureCode: string; defaultEnabled: boolean; defaultUserEditable: boolean; sortOrder: number; }> }> {
  const rows = await fetchCatalogRows();
  return {
    ok: true,
    catalog: rows.map((row) => ({
      notificationCode: row.notification_code,
      notificationName: row.notification_name,
      description: String(row.description || ''),
      featureCode: row.feature_code,
      defaultEnabled: Boolean(row.default_enabled),
      defaultUserEditable: Boolean(row.default_user_editable),
      sortOrder: Number(row.sort_order)
    }))
  };
}

export async function listResolvedNotificationPreferences(input: { token: string }): Promise<ListResult> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const ctx = await resolveActiveContext(token);
  if (!ctx.ok) return ctx;
  const preferences = await resolvePreferences(ctx.context);
  return {
    ok: true,
    activeProfile: {
      ...ctx.activeProfile,
      roleName: roleDisplayName(ctx.context.roleCode)
    },
    preferences
  };
}

export async function updateUserNotificationPreferences(input: {
  token: string;
  updates: Array<{ notificationCode: string; enabled: boolean }>;
}): Promise<
  | { ok: true; updated: string[]; skipped: Array<{ notificationCode: string; reason: string }>; preferences: ResolvedPreference[] }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  const updates = Array.isArray(input.updates) ? input.updates : [];
  if (!token) return { ok: false, error: 'Token is required' };
  if (!updates.length) return { ok: false, error: 'At least one update is required' };

  const ctx = await resolveActiveContext(token);
  if (!ctx.ok) return ctx;

  const resolvedBefore = await resolvePreferences(ctx.context);
  const resolvedMap = new Map(resolvedBefore.map((row) => [row.notificationCode, row]));

  const updated: string[] = [];
  const skipped: Array<{ notificationCode: string; reason: string }> = [];

  for (const patch of updates) {
    const code = String(patch.notificationCode || '').trim().toUpperCase();
    const desired = Boolean(patch.enabled);
    if (!code) {
      skipped.push({ notificationCode: '', reason: 'Invalid notificationCode' });
      continue;
    }

    const row = resolvedMap.get(code);
    if (!row) {
      skipped.push({ notificationCode: code, reason: 'Unknown notification code' });
      continue;
    }
    if (!row.featureEnabled) {
      skipped.push({ notificationCode: code, reason: 'Feature disabled' });
      continue;
    }
    if (!row.isEditable) {
      skipped.push({ notificationCode: code, reason: row.lockReason || 'Preference is locked by policy' });
      continue;
    }

    await db.query(
      `INSERT INTO user_notification_preferences (account_id, profile_id, notification_code, is_enabled, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       ON CONFLICT (profile_id, notification_code) DO UPDATE
         SET is_enabled = EXCLUDED.is_enabled,
             updated_at = NOW()`,
      [ctx.context.accountId, ctx.context.profileId, code, desired]
    );
    updated.push(code);
  }

  const resolvedAfter = await resolvePreferences(ctx.context);
  return { ok: true, updated, skipped, preferences: resolvedAfter };
}

export async function listInstitutionNotificationPolicies(input: {
  token: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      roleCode: string;
      canManage: boolean;
      policies: Array<{
        notificationCode: string;
        roleCode: string;
        policyMode: PolicyMode;
        defaultEnabledOverride: boolean | null;
      }>;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const ctx = await resolveActiveContext(token);
  if (!ctx.ok) return ctx;

  const result = await db.query(
    `SELECT notification_code, role_code, policy_mode, default_enabled_override
     FROM institution_notification_policies
     WHERE institution_id = $1
       AND is_active = TRUE
     ORDER BY notification_code ASC, role_code ASC`,
    [ctx.context.institutionId]
  );

  return {
    ok: true,
    institutionId: ctx.context.institutionId,
    roleCode: ctx.context.roleCode,
    canManage: canManageInstitutionNotificationPolicies(ctx.context.roleCode),
    policies: (result.rows as PolicyRow[]).map((row: PolicyRow) => ({
      notificationCode: row.notification_code,
      roleCode: row.role_code,
      policyMode: row.policy_mode,
      defaultEnabledOverride: row.default_enabled_override
    }))
  };
}

export async function listSoftwareNotificationPolicies(input: {
  token: string;
}): Promise<
  | {
      ok: true;
      roleCode: string;
      canManage: boolean;
      policies: Array<{
        notificationCode: string;
        roleCode: string;
        policyMode: PolicyMode;
        defaultEnabledOverride: boolean | null;
      }>;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const ctx = await resolveActiveContext(token);
  if (!ctx.ok) return ctx;

  const result = await db.query(
    `SELECT notification_code, role_code, policy_mode, default_enabled_override
     FROM notification_role_policy_defaults
     WHERE is_active = TRUE
     ORDER BY notification_code ASC, role_code ASC`
  );

  return {
    ok: true,
    roleCode: ctx.context.roleCode,
    canManage: canManageSoftwareNotificationPolicies(ctx.context.roleCode),
    policies: (result.rows as PolicyRow[]).map((row: PolicyRow) => ({
      notificationCode: row.notification_code,
      roleCode: row.role_code,
      policyMode: row.policy_mode,
      defaultEnabledOverride: row.default_enabled_override
    }))
  };
}

export async function upsertInstitutionNotificationPolicy(input: {
  token: string;
  notificationCode: string;
  roleCode?: string;
  policyMode: PolicyMode;
  defaultEnabledOverride?: boolean | null;
}): Promise<
  | {
      ok: true;
      policy: {
        notificationCode: string;
        roleCode: string;
        policyMode: PolicyMode;
        defaultEnabledOverride: boolean | null;
      };
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  const notificationCode = String(input.notificationCode || '').trim().toUpperCase();
  const roleCode = String(input.roleCode || '*').trim().toUpperCase() || '*';
  const policyMode = input.policyMode;
  const defaultEnabledOverride =
    input.defaultEnabledOverride === undefined ? null : Boolean(input.defaultEnabledOverride);

  if (!token) return { ok: false, error: 'Token is required' };
  if (!notificationCode) return { ok: false, error: 'notificationCode is required' };

  const ctx = await resolveActiveContext(token);
  if (!ctx.ok) return ctx;
  if (!canManageInstitutionNotificationPolicies(ctx.context.roleCode)) {
    return { ok: false, error: 'Not allowed to manage institution notification policies' };
  }

  const check = await db.query(
    `SELECT notification_code
     FROM notification_catalog
     WHERE notification_code = $1
       AND is_active = TRUE`,
    [notificationCode]
  );
  if (!check.rowCount) return { ok: false, error: 'Unknown notification code' };

  await db.query(
    `INSERT INTO institution_notification_policies
      (institution_id, notification_code, role_code, policy_mode, default_enabled_override, is_active, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), NOW())
     ON CONFLICT (institution_id, notification_code, role_code) DO UPDATE
       SET policy_mode = EXCLUDED.policy_mode,
           default_enabled_override = EXCLUDED.default_enabled_override,
           is_active = TRUE,
           updated_at = NOW()`,
    [ctx.context.institutionId, notificationCode, roleCode, policyMode, defaultEnabledOverride]
  );

  return {
    ok: true,
    policy: {
      notificationCode,
      roleCode,
      policyMode,
      defaultEnabledOverride
    }
  };
}

export async function upsertSoftwareNotificationPolicy(input: {
  token: string;
  notificationCode: string;
  roleCode?: string;
  policyMode: PolicyMode;
  defaultEnabledOverride?: boolean | null;
}): Promise<
  | {
      ok: true;
      policy: {
        notificationCode: string;
        roleCode: string;
        policyMode: PolicyMode;
        defaultEnabledOverride: boolean | null;
      };
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  const notificationCode = String(input.notificationCode || '').trim().toUpperCase();
  const roleCode = String(input.roleCode || '*').trim().toUpperCase() || '*';
  const policyMode = input.policyMode;
  const defaultEnabledOverride =
    input.defaultEnabledOverride === undefined ? null : Boolean(input.defaultEnabledOverride);

  if (!token) return { ok: false, error: 'Token is required' };
  if (!notificationCode) return { ok: false, error: 'notificationCode is required' };

  const ctx = await resolveActiveContext(token);
  if (!ctx.ok) return ctx;
  if (!canManageSoftwareNotificationPolicies(ctx.context.roleCode)) {
    return { ok: false, error: 'Not allowed to manage software notification policies' };
  }

  const check = await db.query(
    `SELECT notification_code
     FROM notification_catalog
     WHERE notification_code = $1
       AND is_active = TRUE`,
    [notificationCode]
  );
  if (!check.rowCount) return { ok: false, error: 'Unknown notification code' };

  await db.query(
    `INSERT INTO notification_role_policy_defaults
      (notification_code, role_code, policy_mode, default_enabled_override, is_active, created_at, updated_at)
     VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
     ON CONFLICT (notification_code, role_code) DO UPDATE
       SET policy_mode = EXCLUDED.policy_mode,
           default_enabled_override = EXCLUDED.default_enabled_override,
           is_active = TRUE,
           updated_at = NOW()`,
    [notificationCode, roleCode, policyMode, defaultEnabledOverride]
  );

  return {
    ok: true,
    policy: {
      notificationCode,
      roleCode,
      policyMode,
      defaultEnabledOverride
    }
  };
}

export async function notificationsServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'notifications-service' };
}
