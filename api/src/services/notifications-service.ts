import { communicationActions, featureEnabled } from './feature-policy.js';
import {inboxSql,visibleInbox} from '../repositories/frequent-reads.js';
import {alertPage,readAlerts,type AlertFilter,type SeenAlert} from '../repositories/alerts.js';
import { db } from '../db.js';
import { audiencePolicy, saveOptional, sosRecipients, validTargets } from '../repositories/notification-eligibility.js';
import { transaction } from '../repositories/onboarding.js';
import { authenticatedAccess,type TenantAccessProfile } from './tenant-access-service.js';
import {changeScopes} from './mobile-changes.js';
import { sendViaProvider } from './notification-providers-service.js';
import {detachDevice} from '../repositories/push-devices.js';

type PolicyMode = 'INHERIT' | 'MANDATORY_ON' | 'MANDATORY_OFF' | 'USER_CONTROLLED';

type NotificationCatalogRow = {
  audience_roles?: string[];
  audience_permissions?: string[];
  audience_features?: string[];
  employee_required?: boolean;
  required_roles?: string[];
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
  permissions?: string[];
  disabledFeatures?: Set<string>;
  campusId?: string | null;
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
  const out = await authenticatedAccess({ token });
  if (!out.ok) return out;
  if (!out.activeProfile) return { ok: false, error: 'No active profile found' };
  return {
    ok: true,
    context: {
      accountId: out.access.accountId,
      permissions: out.access.permissions,
      disabledFeatures: out.access.disabledFeatures,
      campusId: out.activeProfile.campusId,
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


  const productScope = featureRows.find(
    (row) => row.feature_code === featureCode && row.scope_type === 'PRODUCT' && row.scope_ref_id == null
  );
  return featureEnabled(productScope?.is_enabled, institutionScope?.is_enabled);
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
       audience_roles, audience_permissions, audience_features, employee_required, required_roles, sort_order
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

async function fetchUserPreferences(profileId: string, accountId:string): Promise<Map<string, boolean>> {
  const result = await db.query(
    `SELECT notification_code, is_enabled
     FROM user_notification_preferences
     WHERE profile_id = $1 AND account_id=$2`,
    [profileId, accountId]
  );
  return new Map((result.rows as PrefRow[]).map((row: PrefRow) => [row.notification_code, Boolean(row.is_enabled)]));
}

async function fetchFeatureFlags(featureCodes: string[], institutionId: string): Promise<FeatureFlagRow[]> {
  if (!featureCodes.length) return [];
  const result = await db.query(
    `SELECT feature_code, scope_type, scope_ref_id::text,
       is_enabled AND school_plan_allows($2,feature_code) AS is_enabled
     FROM feature_flags
     WHERE feature_code = ANY($1::text[])
       AND (
         (scope_type = 'PRODUCT' AND scope_ref_id IS NULL)
         OR (scope_type = 'INSTITUTION' AND scope_ref_id = $2::uuid)
         OR (scope_type='CAMPUS' AND scope_ref_id IN (SELECT id FROM campuses WHERE institution_id=$2))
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
    fetchUserPreferences(context.profileId,context.accountId)
  ]);
  const featureCodes = [...new Set(catalogRows.flatMap(row=>[row.feature_code,...(row.audience_features||[])]))];
  const featureFlags = await fetchFeatureFlags(featureCodes, context.institutionId);

  return catalogRows.map(row=>resolvePreference(row,context,softwarePolicies,institutionPolicies,featureFlags,userPrefs))
    .filter(item=>item.featureEnabled && (item.enabled || item.isEditable));
}

export function resolvePreference(row:NotificationCatalogRow,context:Omit<ActiveContext,'accountId'|'profileId'>,
  softwarePolicies:PolicyRow[],institutionPolicies:PolicyRow[],featureFlags:FeatureFlagRow[],userPrefs:Map<string,boolean>,
  event:'standard'|'group'|'important'='standard'):ResolvedPreference {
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

  const role=normalizeRoleCode(context.roleCode);
  const employee=!['PARENT','STUDENT','USER','VENDOR','ALUMNI_USER'].includes(role);
  const modes=[softwarePolicy?.policy_mode,institutionPolicy?.policy_mode];
  if(modes.includes('MANDATORY_OFF')){
    enabled=false;
    editable=false;
    lockReason='Disabled by policy';
  }else if(modes.includes('MANDATORY_ON') || event==='important' ||
    (event!=='group' && (row.required_roles?.includes(role) || (employee && row.employee_required)))){
    enabled=true;
    editable=false;
    lockReason='Required for your role';
  }
  const featureEnabled = (!row.audience_roles || row.audience_roles.some(r=>r==='*'||r===role))
    && (!row.notification_code.startsWith('SUPPORT_') || employee)
    && (!context.permissions || !row.audience_permissions?.length ||
      row.audience_permissions.some(p=>context.permissions!.includes(p)))
    && [row.feature_code,...(row.audience_features||[])].every(code=>
      !context.disabledFeatures?.has(code) && effectiveFeatureEnabled(code,context.institutionId,featureFlags)
      && !featureFlags.some(f=>f.feature_code===code && f.scope_type==='CAMPUS' &&
        f.scope_ref_id===context.campusId && !f.is_enabled));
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

  const changes = new Map<string,boolean>();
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

    changes.set(code,desired);
  }
  await transaction(c=>saveOptional(c,ctx.context,changes));
  const updated = [...changes.keys()];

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

  const ctx = await resolveAccessForToken(token);
  if (!ctx.ok) return ctx;
  if (!canManageInstitutionNotificationPolicies(ctx.context.roleCode) ||
      !ctx.permissions.includes('notifications.policy.institution.manage')) {
    return { ok: false, error: 'Not allowed to manage institution notification policies' };
  }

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
    canManage: true,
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

  const ctx = await resolveAccessForToken(token);
  if (!ctx.ok) return ctx;
  if (!canManageSoftwareNotificationPolicies(ctx.context.roleCode) ||
      !ctx.permissions.includes('notifications.policy.software.manage')) {
    return { ok: false, error: 'Not allowed to manage software notification policies' };
  }

  const result = await db.query(
    `SELECT notification_code, role_code, policy_mode, default_enabled_override
     FROM notification_role_policy_defaults
     WHERE is_active = TRUE
     ORDER BY notification_code ASC, role_code ASC`
  );

  return {
    ok: true,
    roleCode: ctx.context.roleCode,
    canManage: true,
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

  const ctx = await resolveAccessForToken(token);
  if (!ctx.ok) return ctx;
  if (!canManageInstitutionNotificationPolicies(ctx.context.roleCode) ||
      !ctx.permissions.includes('notifications.policy.institution.manage')) {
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

  const ctx = await resolveAccessForToken(token);
  if (!ctx.ok) return ctx;
  if (!canManageSoftwareNotificationPolicies(ctx.context.roleCode) ||
      !ctx.permissions.includes('notifications.policy.software.manage')) {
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

type CommunicationRecipient = {
  profileId: string;
  accountId: string;
  roleCode: string;
  name: string;
};

type CommunicationDeliveryChannel = 'IN_APP' | 'PUSH' | 'EMAIL' | 'SMS' | 'WHATSAPP';

type CommunicationDeliveryRow = {
  id: string;
  institutionId: string;
  profileId: string;
  threadId: string | null;
  messageId: string | null;
  channel: CommunicationDeliveryChannel;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  attemptCount: number;
  payloadJson: Record<string, unknown>;
  threadType: string;
  roleCode: string;
};

type ReminderRuleType = 'ATTENDANCE_REMINDER' | 'ATTENDANCE_OVERDUE' | 'PICKUP_REMINDER' | 'CUSTOM';

type ReminderRuleRow = {
  id: string;
  institution_id: string;
  campus_id: string | null;
  rule_code: string;
  rule_name: string;
  rule_type: ReminderRuleType;
  trigger_time: string | null;
  notify_minutes_before: number;
  target_roles: string[] | null;
  target_profile_ids: string[] | null;
  is_enabled: boolean;
  config_json: Record<string, unknown> | null;
};

async function resolveAccessForToken(token: string, targetCampusId?: string | null, targetInstitutionId?: string): Promise<
  | {
      ok: true;
      context: ActiveContext;
      activeProfile: ActiveProfileView;
      actions: ReturnType<typeof communicationActions>;
      actor: TenantAccessProfile;
      allowedCampusIds: string[];
      wholeSchool:boolean;
      permissions: string[];
      isCompanyRole: boolean;
    }
  | { ok: false; error: string }
> {
  const access=await authenticatedAccess({token,targetCampusId:targetCampusId||undefined,targetInstitutionId});
  if (!access.ok) return access;
  const {activeProfile}=access;
  return {
    ok: true,
    context: {accountId:access.access.accountId,profileId:activeProfile.profileId,
      roleCode:normalizeRoleCode(activeProfile.roleCode),institutionId:targetInstitutionId||activeProfile.tenantId},
    activeProfile,
    actions: communicationActions(access.access.permissions, access.access.disabledFeatures),
    actor:access.access,
    allowedCampusIds: access.access.allowedCampusIds,
    wholeSchool:access.access.isCompanyRole||['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(access.access.roleCode),
    permissions: access.access.permissions,
    isCompanyRole: access.access.isCompanyRole
  };
}

function normalizeArrayStrings(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((x) => String(x || '').trim())
    .filter(Boolean);
}

function normalizeCommunicationDeliveryChannel(input: unknown): CommunicationDeliveryChannel | null {
  const channel = String(input || '').trim().toUpperCase();
  if (channel === 'IN_APP' || channel === 'PUSH' || channel === 'EMAIL' || channel === 'SMS' || channel === 'WHATSAPP') {
    return channel;
  }
  return null;
}

function normalizeJsonObject(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

function computeCommunicationRetryAt(attemptCount: number): string {
  const exponent = Math.min(6, Math.max(1, attemptCount));
  const delayMinutes = Math.pow(2, exponent);
  const dt = new Date();
  dt.setMinutes(dt.getMinutes() + delayMinutes);
  return dt.toISOString();
}

function buildCommunicationDeepLink(input: {
  threadType: string;
  roleCode: string;
  payloadJson: Record<string, unknown>;
}): string {
  const payload = normalizeJsonObject(input.payloadJson.metaJson);
  const explicit = String(payload.deepLink || input.payloadJson.deepLink || '').trim();
  if (explicit) return explicit.replace(/^\.\//, '');

  const threadType = String(input.threadType || '').trim().toUpperCase();
  if (threadType === 'HOMEWORK') {
    const homeworkId = String(payload.homeworkId || input.payloadJson.homeworkId || '').trim();
    if (homeworkId) {
      const suffix = String(input.roleCode || '').trim().toUpperCase() === 'PARENT' ? '&from=parent' : '';
      return `homework_detail.html?id=${encodeURIComponent(homeworkId)}${suffix}`;
    }
    return 'homework_parent.html';
  }
  if (threadType === 'CIRCULAR') return 'circulars_feed.html';
  if (threadType === 'ANNOUNCEMENT') return 'notice_board.html';
  return 'notifications_communication.html';
}

async function resolveCommunicationRecipients(input: {
  institutionId: string;
  campusId?: string | null;
  targetRoles: string[];
  targetProfileIds: string[];
}): Promise<CommunicationRecipient[]> {
  const targetRoles = Array.from(new Set(input.targetRoles.map((x) => normalizeRoleCode(x)).filter(Boolean)));
  const targetProfileIds = Array.from(new Set(input.targetProfileIds.map((x) => String(x || '').trim()).filter(Boolean)));
  if (!targetRoles.length && !targetProfileIds.length) return [];

  const result = await db.query(
    `SELECT
       p.id::text AS profile_id,
       p.account_id::text AS account_id,
       p.display_name,
       COALESCE(
         MAX(CASE WHEN pr.is_primary THEN r.role_code END),
         MIN(r.role_code),
         'USER'
       ) AS primary_role_code
     FROM auth_profiles p
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     LEFT JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     WHERE p.is_active = TRUE
       AND p.institution_id = $1::uuid
       AND ($2::uuid IS NULL OR p.campus_id = $2::uuid)
       AND (
         (cardinality($3::uuid[]) > 0 AND p.id = ANY($3::uuid[]))
         OR
         (cardinality($4::text[]) > 0 AND EXISTS (
           SELECT 1
           FROM auth_profile_roles pr2
           JOIN roles r2
             ON r2.id = pr2.role_id
            AND r2.is_active = TRUE
           WHERE pr2.profile_id = p.id
             AND pr2.is_active = TRUE
             AND r2.role_code = ANY($4::text[])
         ))
       )
     GROUP BY p.id, p.account_id, p.display_name`,
    [
      input.institutionId,
      input.campusId || null,
      targetProfileIds,
      targetRoles
    ]
  );

  return result.rows.map((row: any) => ({
    profileId: String(row.profile_id),
    accountId: String(row.account_id),
    roleCode: normalizeRoleCode(String(row.primary_role_code || 'USER')),
    name: String(row.display_name || '')
  }));
}

export async function notificationDecisions(institutionId:string,code:string,profiles:string[],campus:string|null,important=false){
  const policy=await audiencePolicy(institutionId,code,profiles,campus);
  if(!policy)return null;
  const {rule,rows,flags}=policy;
  return new Map(rows.map(r=>[r.id,resolvePreference(rule.catalog,{institutionId,roleCode:r.role,campusId:r.campus},
    rule.defaults,rule.policies,flags,new Map(r.preference===null?[]:[[code,r.preference]]),important?'important':'standard')]));
}

export async function sendCommunicationMessageInternal(input: {
  actor: {
    accountId: string;
    profileId: string;
    institutionId: string;
    campusId?: string | null;
    roleCode: string;
    actorName: string;
  };
  title: string;
  body: string;
  threadType: 'ANNOUNCEMENT' | 'HOMEWORK' | 'CIRCULAR' | 'DIRECT' | 'SYSTEM';
  messageType: 'TEXT' | 'HOMEWORK' | 'CIRCULAR' | 'SYSTEM';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  targetRoles: string[];
  targetProfileIds: string[];
  campusId?: string | null;
  notificationCode?: string;
  attachmentsJson?: unknown[];
  metaJson?: Record<string, unknown>;
},client:Pick<typeof db,"query">=db): Promise<
  | {
      ok: true;
      threadId: string;
      messageId: string;
      recipientCount: number;
      skippedByPreference: number;
    }
  | { ok: false; error: string }
> {
  const recipientsAll = await resolveCommunicationRecipients({
    institutionId: input.actor.institutionId,
    campusId: input.campusId || null,
    targetRoles: input.targetRoles,
    targetProfileIds: input.targetProfileIds
  });

  const selfProfileId = String(input.actor.profileId);
  const uniqueRecipients = recipientsAll.filter((r) => r.profileId !== selfProfileId);
  if (!uniqueRecipients.length) return { ok: false, error: 'No matching recipients found' };

  const notificationCode = input.threadType==='CIRCULAR'?'CIRCULAR_POSTED':
    input.threadType==='HOMEWORK'?'HOMEWORK_POSTED':input.threadType==='DIRECT'?'DIRECT_MESSAGE':
    String(input.notificationCode || 'GENERAL_ANNOUNCEMENT').trim().toUpperCase();
  const decisions=await notificationDecisions(input.actor.institutionId,notificationCode,
    uniqueRecipients.map(r=>r.profileId),input.campusId||null,
    notificationCode==='CIRCULAR_POSTED' && ['HIGH','URGENT'].includes(input.priority));
  const recipients=uniqueRecipients.filter(r=>decisions?.get(r.profileId)?.enabled);
  const skippedByPreference=uniqueRecipients.length-recipients.length;

  if (!recipients.length) {
    return { ok: false, error: 'All recipients are filtered by notification preferences/policies' };
  }

  const threadResult = await client.query(
    `INSERT INTO communication_threads
      (institution_id, campus_id, thread_type, target_scope, target_roles, title, meta_json, created_by_account_id, created_by_profile_id, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5::text[], $6, $7::jsonb, $8::uuid, $9::uuid, NOW(), NOW())
     RETURNING id::text`,
    [
      input.actor.institutionId,
      input.campusId || null,
      input.threadType,
      input.targetRoles.length && input.targetProfileIds.length ? 'MIXED' : (input.targetRoles.length ? 'ROLE' : 'PROFILE'),
      input.targetRoles,
      input.title,
      JSON.stringify(input.metaJson || {}),
      input.actor.accountId,
      input.actor.profileId
    ]
  );
  const threadId = String(threadResult.rows[0].id);

  const messageResult = await client.query(
    `INSERT INTO communication_messages
      (thread_id, institution_id, sender_profile_id, sender_account_id, message_type, title, body, attachments_json, priority, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8::jsonb, $9, NOW())
     RETURNING id::text`,
    [
      threadId,
      input.actor.institutionId,
      input.actor.profileId,
      input.actor.accountId,
      input.messageType,
      input.title,
      input.body,
      JSON.stringify(Array.isArray(input.attachmentsJson) ? input.attachmentsJson : []),
      input.priority
    ]
  );
  const messageId = String(messageResult.rows[0].id);

  await client.query(
    `INSERT INTO communication_thread_participants (thread_id, profile_id, role_code, is_sender, is_active, joined_at)
     VALUES ($1::uuid, $2::uuid, $3, TRUE, TRUE, NOW())
     ON CONFLICT (thread_id, profile_id) DO UPDATE
       SET role_code = EXCLUDED.role_code,
           is_sender = TRUE,
           is_active = TRUE`,
    [threadId, input.actor.profileId, input.actor.roleCode]
  );

  for (const recipient of recipients) {
    await client.query(
      `INSERT INTO communication_thread_participants (thread_id, profile_id, role_code, is_sender, is_active, joined_at)
       VALUES ($1::uuid, $2::uuid, $3, FALSE, TRUE, NOW())
       ON CONFLICT (thread_id, profile_id) DO UPDATE
         SET role_code = EXCLUDED.role_code,
             is_sender = FALSE,
             is_active = TRUE`,
      [threadId, recipient.profileId, recipient.roleCode]
    );

    await client.query(
      `INSERT INTO communication_inbox
        (institution_id, profile_id, thread_id, last_message_id, unread_count, is_unread, is_muted, is_archived, updated_at, created_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1, TRUE, FALSE, FALSE, NOW(), NOW())
       ON CONFLICT (profile_id, thread_id) DO UPDATE
         SET last_message_id = EXCLUDED.last_message_id,
             unread_count = communication_inbox.unread_count + 1,
             is_unread = TRUE,
             is_archived = FALSE,
             updated_at = NOW()`,
      [input.actor.institutionId, recipient.profileId, threadId, messageId]
    );
  }

  await client.query(
    `INSERT INTO communication_inbox
      (institution_id, profile_id, thread_id, last_message_id, unread_count, is_unread, is_muted, is_archived, last_read_at, updated_at, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 0, FALSE, FALSE, FALSE, NOW(), NOW(), NOW())
     ON CONFLICT (profile_id, thread_id) DO UPDATE
       SET last_message_id = EXCLUDED.last_message_id,
           unread_count = 0,
           is_unread = FALSE,
           last_read_at = NOW(),
           is_archived = FALSE,
           updated_at = NOW()`,
    [input.actor.institutionId, input.actor.profileId, threadId, messageId]
  );

  const deliveryPayload = notificationCode==='SOS_ALERT' ? {
    title:'SOS Alert',body:'Open the app to review an urgent alert.',priority:input.priority,
    notificationCode,threadType:input.threadType,messageType:input.messageType
  } : {
    title: input.title,
    body: input.body,
    priority: input.priority,
    notificationCode: notificationCode || null,
    senderName: input.actor.actorName,
    threadType: input.threadType,
    messageType: input.messageType,
    metaJson: input.metaJson || {}
  };

  for (const recipient of recipients) {
    await client.query(
      `INSERT INTO notification_delivery_queue
        (institution_id, profile_id, thread_id, message_id, channel, status, payload_json, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'IN_APP', 'PENDING', $5::jsonb, NOW(), NOW())`,
      [
        input.actor.institutionId,
        recipient.profileId,
        threadId,
        messageId,
        JSON.stringify(deliveryPayload)
      ]
    );
  }

  const tokenRows = await client.query(
    `SELECT DISTINCT profile_id::text AS profile_id
     FROM notification_device_tokens
     WHERE profile_id = ANY($1::uuid[])
       AND institution_id=$2 AND is_active = TRUE`,
    [recipients.map((r) => r.profileId),input.actor.institutionId]
  );
  const profilesWithPush = new Set(tokenRows.rows.map((row: any) => String(row.profile_id)));

  for (const recipient of recipients) {
    if (!profilesWithPush.has(recipient.profileId)) continue;
    await client.query(
      `INSERT INTO notification_delivery_queue
        (institution_id, profile_id, thread_id, message_id, channel, status, payload_json, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'PUSH', 'PENDING', $5::jsonb, NOW(), NOW())`,
      [
        input.actor.institutionId,
        recipient.profileId,
        threadId,
        messageId,
        JSON.stringify(deliveryPayload)
      ]
    );
  }

  return { ok: true, threadId, messageId, recipientCount: recipients.length, skippedByPreference };
}

async function claimCommunicationDeliveryRows(limit: number): Promise<string[]> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const pick = await client.query(
      `SELECT id::text
       FROM notification_delivery_queue
       WHERE status = 'PENDING'
         AND next_attempt_at <= NOW()
       ORDER BY created_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [limit]
    );
    const ids = pick.rows.map((row: any) => String(row.id || '')).filter(Boolean);
    if (!ids.length) {
      await client.query('COMMIT');
      return [];
    }
    await client.query(
      `UPDATE notification_delivery_queue
       SET attempt_count = attempt_count + 1,
           next_attempt_at = NOW() + INTERVAL '2 minutes',
           updated_at = NOW()
       WHERE id = ANY($1::uuid[])`,
      [ids]
    );
    await client.query('COMMIT');
    return ids;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function loadCommunicationDeliveryRows(ids: string[]): Promise<CommunicationDeliveryRow[]> {
  if (!ids.length) return [];
  const result = await db.query(
    `SELECT
       q.id::text AS id,
       q.institution_id::text AS institution_id,
       q.profile_id::text AS profile_id,
       q.thread_id::text AS thread_id,
       q.message_id::text AS message_id,
       q.channel,
       q.status,
       q.attempt_count,
       q.payload_json,
       (t.family_message_id IS NOT NULL AND EXISTS (
         SELECT FROM family_reads r WHERE r.institution_id=q.institution_id AND r.campus_id=t.campus_id
           AND r.id=t.family_message_id AND r.reader=q.profile_id)) AS chat_read,
       COALESCE(t.thread_type, 'SYSTEM') AS thread_type,
       COALESCE(tp.role_code, 'USER') AS role_code
     FROM notification_delivery_queue q
     LEFT JOIN communication_threads t
       ON t.id = q.thread_id AND t.institution_id=q.institution_id
     LEFT JOIN communication_thread_participants tp
       ON tp.thread_id = q.thread_id
      AND tp.profile_id = q.profile_id
     WHERE q.id = ANY($1::uuid[])`,
    [ids]
  );

  return result.rows
    .map((row: any) => {
      const channel = normalizeCommunicationDeliveryChannel(row.channel);
      if (!channel) return null;
      return {
        id: String(row.id),
        institutionId: String(row.institution_id),
        profileId: String(row.profile_id),
        threadId: row.thread_id ? String(row.thread_id) : null,
        messageId: row.message_id ? String(row.message_id) : null,
        channel,
        status: String(row.status) as CommunicationDeliveryRow['status'],
        attemptCount: Number(row.attempt_count || 0),
        payloadJson: {...normalizeJsonObject(row.payload_json),chatRead:row.chat_read===true},
        threadType: String(row.thread_type || 'SYSTEM'),
        roleCode: normalizeRoleCode(String(row.role_code || 'USER'))
      } satisfies CommunicationDeliveryRow;
    })
    .filter(Boolean) as CommunicationDeliveryRow[];
}

async function loadCommunicationPushTokens(
  institutionId: string,
  profileIds: string[]
): Promise<Map<string, string[]>> {
  if (!profileIds.length) return new Map();
  const result = await db.query(
    `SELECT d.profile_id::text AS profile_id, d.token
     FROM notification_device_tokens d
     JOIN auth_profiles p ON p.id=d.profile_id AND p.institution_id=d.institution_id AND p.account_id=d.account_id
     JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
     WHERE d.institution_id = $1::uuid AND p.is_active
       AND d.profile_id = ANY($2::uuid[])
       AND d.platform IN ('ANDROID', 'IOS')
       AND d.is_active = TRUE
     ORDER BY d.last_seen_at DESC`,
    [institutionId, profileIds]
  );
  const map = new Map<string, string[]>();
  for (const row of result.rows as any[]) {
    const profileId = String(row.profile_id || '').trim();
    const token = String(row.token || '').trim();
    if (!profileId || !token) continue;
    if (!map.has(profileId)) map.set(profileId, []);
    const list = map.get(profileId)!;
    if (!list.includes(token)) list.push(token);
  }
  return map;
}

async function finalizeCommunicationDeliveryRow(input: {
  id: string;
  status: 'SENT' | 'FAILED' | 'SKIPPED' | 'PENDING';
  lastError?: string | null;
  nextAttemptAt?: string | null;
  delivered?: boolean;
}): Promise<void> {
  await db.query(
    `UPDATE notification_delivery_queue
     SET status = $2,
         delivered_at = CASE WHEN $3 THEN NOW() ELSE delivered_at END,
         last_error = $4,
         next_attempt_at = COALESCE($5::timestamptz, next_attempt_at),
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [
      input.id,
      input.status,
      Boolean(input.delivered),
      input.lastError || null,
      input.nextAttemptAt || null
    ]
  );
}

async function dispatchCommunicationDeliveryRow(
  row: CommunicationDeliveryRow,
  pushTokensByProfile: Map<string, string[]>
): Promise<'SENT' | 'FAILED' | 'SKIPPED'> {
  const title = String(row.payloadJson.title || '').trim() || 'Gurukul Genius';
  const body = String(row.payloadJson.body || '').trim() || 'You have a new update';

  if (row.channel === 'IN_APP') {
    await finalizeCommunicationDeliveryRow({
      id: row.id,
      status: 'SENT',
      delivered: true,
      lastError: null
    });
    return 'SENT';
  }

  if (row.channel !== 'PUSH') {
    await finalizeCommunicationDeliveryRow({
      id: row.id,
      status: 'SKIPPED',
      lastError: `Unsupported communication delivery channel: ${row.channel}`
    });
    return 'SKIPPED';
  }

  if(row.payloadJson.chatRead===true){
    await finalizeCommunicationDeliveryRow({id:row.id,status:'SKIPPED',lastError:'Message already read'});
    return 'SKIPPED';
  }
  const deviceTokens = pushTokensByProfile.get(row.profileId) || [];
  if (!deviceTokens.length) {
    await finalizeCommunicationDeliveryRow({
      id: row.id,
      status: 'SKIPPED',
      lastError: 'No active mobile device tokens found for recipient'
    });
    return 'SKIPPED';
  }

  const deepLink = buildCommunicationDeepLink({
    threadType: row.threadType,
    roleCode: row.roleCode,
    payloadJson: row.payloadJson
  });

  const providerResult = await sendViaProvider({
    channel: 'PUSH',
    notificationId: row.id,
    institutionId: row.institutionId,
    recipient: {
      profileId: row.profileId,
      displayName: row.roleCode,
      deviceTokens
    },
    title,
    body,
    payloadJson: {
      ...row.payloadJson,
      threadId: row.threadId,
      messageId: row.messageId,
      notificationQueueId: row.id,
      deep_link: deepLink
    },
    priority: String(row.payloadJson.priority || 'NORMAL').trim().toUpperCase() as 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
  });

  if (providerResult.ok) {
    await finalizeCommunicationDeliveryRow({
      id: row.id,
      status: 'SENT',
      delivered: providerResult.finalStatus==='DELIVERED',
      lastError: null
    });
    return 'SENT';
  }

  const shouldRetry = row.attemptCount < 3;
  await finalizeCommunicationDeliveryRow({
    id: row.id,
    status: shouldRetry ? 'PENDING' : 'FAILED',
    lastError: providerResult.errorMessage || providerResult.errorCode || 'Push provider send failed',
    nextAttemptAt: shouldRetry ? computeCommunicationRetryAt(row.attemptCount) : null
  });
  return shouldRetry ? 'FAILED' : 'FAILED';
}

export async function processCommunicationDeliveryQueue(input?: {
  limit?: number;
}): Promise<{ ok: true; processed: number; sent: number; failed: number; skipped: number }> {
  const limitRaw = Number(input?.limit || 100);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(500, Math.trunc(limitRaw))) : 100;

  const ids = await claimCommunicationDeliveryRows(limit);
  if (!ids.length) return { ok: true, processed: 0, sent: 0, failed: 0, skipped: 0 };

  const rows = await loadCommunicationDeliveryRows(ids);
  const tenants = new Map<string,Set<string>>();
  for (const row of rows) {
    if (row.channel !== 'PUSH') continue;
    const profiles = tenants.get(row.institutionId) ?? new Set<string>();
    tenants.set(row.institutionId,profiles);
    profiles.add(row.profileId);
  }
  const devices = new Map<string,Map<string,string[]>>();
  for (const [tenant, profiles] of tenants) {
    devices.set(tenant,await loadCommunicationPushTokens(tenant,[...profiles]));
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const row of rows) {
    const status = await dispatchCommunicationDeliveryRow(row, devices.get(row.institutionId) ?? new Map());
    if (status === 'SENT') sent += 1;
    else if (status === 'SKIPPED') skipped += 1;
    else failed += 1;
  }

  return {
    ok: true,
    processed: rows.length,
    sent,
    failed,
    skipped
  };
}

export async function sendCommunicationMessage(input: {
  token: string;
  title: string;
  body: string;
  threadType?: 'ANNOUNCEMENT' | 'HOMEWORK' | 'CIRCULAR' | 'DIRECT' | 'SYSTEM';
  messageType?: 'TEXT' | 'HOMEWORK' | 'CIRCULAR' | 'SYSTEM';
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  campusId?: string;
  targetRoles?: string[];
  targetProfileIds?: string[];
  notificationCode?: string;
  attachmentsJson?: unknown[];
  metaJson?: Record<string, unknown>;
}, source: 'composer' | 'publication' = 'composer', publicationInstitutionId?: string): Promise<
  | { ok: true; threadId: string; messageId: string; recipientCount: number; skippedByPreference: number }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };

  const access = await resolveAccessForToken(token, input.campusId, source === 'publication' ? publicationInstitutionId : undefined);
  if (!access.ok) return access;
  if ((source === 'composer' && !access.actions.compose) ||
      !access.actions.message(input.threadType || 'ANNOUNCEMENT') || !access.actions.message(input.messageType || 'TEXT')) {
    return { ok: false, error: 'Not allowed to send communication' };
  }

  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  if (!title || !body) return { ok: false, error: 'Title and body are required' };
  const campus=input.campusId||(access.wholeSchool?null:access.activeProfile.campusId);
  if(!campus&&!access.wholeSchool||campus&&!access.allowedCampusIds.includes(campus))
    return {ok:false,error:'Not allowed to send to this campus'};

  return await sendCommunicationMessageInternal({
    actor: {
      accountId: access.context.accountId,
      profileId: access.context.profileId,
      institutionId: access.context.institutionId,
      campusId: access.activeProfile.campusId || null,
      roleCode: access.context.roleCode,
      actorName: access.activeProfile.name || ''
    },
    title,
    body,
    threadType: input.threadType || 'ANNOUNCEMENT',
    messageType: input.messageType || 'TEXT',
    priority: input.priority || 'NORMAL',
    campusId: campus,
    targetRoles: normalizeArrayStrings(input.targetRoles).map(normalizeRoleCode),
    targetProfileIds: normalizeArrayStrings(input.targetProfileIds),
    notificationCode: String(input.notificationCode || '').trim().toUpperCase() || undefined,
    attachmentsJson: Array.isArray(input.attachmentsJson) ? input.attachmentsJson : [],
    metaJson: (input.metaJson || {}) as Record<string, unknown>
  });
}

export async function listCommunicationInbox(input: {
  token: string;
  filter?:AlertFilter;
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}): Promise<
  | {
      ok: true;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<{
        threadId: string;
        title: string;
        threadType: string;
        metaJson: Record<string, unknown>;
        updatedAt: string;
        unreadCount: number;
        isUnread: boolean;
        isArchived: boolean;
        lastMessage: {
          messageId: string | null;
          title: string;
          body: string;
          priority: string;
          createdAt: string | null;
        } | null;
      }>;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  const access = await resolveAccessForToken(token);
  if (!access.ok) return access;
  if (!access.actions.inbox) {
    return { ok: false, error: 'Not allowed to view communication inbox' };
  }

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(input.pageSize || 20)));
  const offset = (page - 1) * pageSize;
  const includeArchived = Boolean(input.includeArchived);

  const scope=[access.context.profileId,access.context.institutionId,access.allowedCampusIds,includeArchived];
  const pageRows=input.filter?await alertPage(access.actor,input.filter,pageSize,offset):null;
  const countResult = pageRows?{rows:pageRows}:await db.query(`SELECT COUNT(*)::int AS total
    FROM (${visibleInbox}) v WHERE $4::boolean OR NOT v.is_archived`,scope);
  const total = Number(countResult.rows[0]?.total || 0);

  const result = pageRows?{rows:pageRows}:await db.query(
    `SELECT
       i.thread_id::text AS thread_id,
       i.updated_at,
       i.unread_count,
       i.is_unread,
       i.is_archived,
       t.title AS thread_title,
       t.thread_type,
       t.meta_json,
       m.id::text AS message_id,
       m.title AS message_title,
       m.body AS message_body,
       m.priority,
       m.created_at AS message_created_at
     FROM (${visibleInbox}) i
     JOIN communication_threads t
       ON t.id = i.thread_id AND t.institution_id = i.institution_id
     LEFT JOIN communication_messages m
       ON m.id = i.last_message_id AND m.institution_id = i.institution_id AND m.thread_id = i.thread_id
     WHERE ($4::boolean OR NOT i.is_archived)
     ORDER BY i.updated_at DESC, i.thread_id DESC
     LIMIT $5 OFFSET $6`,
    [...scope,pageSize,offset]
  );

  return {
    ok: true,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: result.rows.map((row: any) => ({
      threadId: String(row.thread_id),
      title: String(row.thread_title || ''),
      threadType: String(row.thread_type || ''),
      metaJson: row.meta_json && typeof row.meta_json === 'object' ? row.meta_json : {},
      updatedAt: String(row.updated_at || ''),
      unreadCount: Number(row.unread_count || 0),
      isUnread: Boolean(row.is_unread),
      isArchived: Boolean(row.is_archived),
      ...(input.filter?{action:row.action||null,deadline:row.due_at,units:row.units||[]}:{}),
      lastMessage: row.message_id
        ? {
            messageId: String(row.message_id),
            title: String(row.message_title || ''),
            body: String(row.message_body || ''),
            priority: String(row.priority || 'NORMAL'),
            createdAt: row.message_created_at ? String(row.message_created_at) : null
          }
        : null
    }))
  };
}

export async function inboxSubscription(token:string) {
  const access=await resolveAccessForToken(token);
  return access.ok && access.actions.inbox ? access.context : null;
}

export async function getCommunicationInboxSummary(input: {
  token: string;
}): Promise<
  | {
      ok: true;
      unreadThreads: number;
      unreadMessages: number;
      newestUnread: string | null;
      newestChat: string | null;
      totalThreads: number;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  const access = await resolveAccessForToken(token);
  if (!access.ok) return access;
  if (!access.actions.inbox) {
    return { ok: false, error: 'Not allowed to view communication inbox' };
  }

  const result = await db.query(
    inboxSql,
    [access.context.profileId, access.context.institutionId,access.allowedCampusIds]
  );
  const row = (result.rows[0] || {}) as {
    total_threads?: number;
    unread_threads?: number;
    newest_unread?: string;
    newest_chat?: string;
    unread_messages?: number;
  };
  return {
    ok: true,
    unreadThreads: Number(row.unread_threads || 0),
    newestUnread: row.newest_unread || null,
    newestChat: row.newest_chat || null,
    unreadMessages: Number(row.unread_messages || 0),
    totalThreads: Number(row.total_threads || 0)
  };
}

export async function getCommunicationThreadMessages(input: {
  token: string;
  threadId: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      thread: {
        threadId: string;
        title: string;
        threadType: string;
        metaJson: Record<string, unknown>;
      };
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<{
        messageId: string;
        title: string;
        body: string;
        messageType: string;
        priority: string;
        createdAt: string;
        senderProfileId: string | null;
        senderName: string;
      }>;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  const threadId = String(input.threadId || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  if (!threadId) return { ok: false, error: 'threadId is required' };

  const access = await resolveAccessForToken(token);
  if (!access.ok) return access;
  if (!access.actions.inbox) return { ok: false, error: 'Not allowed to view communication inbox' };

  const threadResult = await db.query(
    `SELECT t.id::text, t.title, t.thread_type, t.meta_json
     FROM communication_threads t JOIN communication_thread_participants p ON p.thread_id=t.id
     WHERE t.id=$1 AND t.institution_id=$2 AND p.profile_id=$3 AND p.is_active
       AND (t.campus_id IS NULL OR t.campus_id=ANY($4::uuid[]))`,
    [threadId, access.context.institutionId,access.context.profileId,access.allowedCampusIds]
  );
  if (!threadResult.rowCount) return { ok: false, error: 'Not allowed to view this thread' };

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.min(200, Math.max(10, Number(input.pageSize || 50)));
  const offset = (page - 1) * pageSize;

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM communication_messages
     WHERE thread_id = $1::uuid AND institution_id = $2::uuid`,
    [threadId, access.context.institutionId]
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const rows = await db.query(
    `SELECT
       m.id::text AS message_id,
       m.title,
       m.body,
       m.message_type,
       m.priority,
       m.created_at,
       m.sender_profile_id::text AS sender_profile_id,
       COALESCE(p.display_name, 'System') AS sender_name
     FROM communication_messages m
     LEFT JOIN auth_profiles p
       ON p.id = m.sender_profile_id
     WHERE m.thread_id = $1::uuid
       AND m.institution_id = $4::uuid
     ORDER BY m.created_at ASC
     LIMIT $2 OFFSET $3`,
    [threadId, pageSize, offset, access.context.institutionId]
  );

  return {
    ok: true,
    thread: {
      threadId: String(threadResult.rows[0].id),
      title: String(threadResult.rows[0].title || ''),
      threadType: String(threadResult.rows[0].thread_type || ''),
      metaJson: threadResult.rows[0].meta_json && typeof threadResult.rows[0].meta_json === 'object'
        ? threadResult.rows[0].meta_json
        : {}
    },
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rows.rows.map((row: any) => ({
      messageId: String(row.message_id),
      title: String(row.title || ''),
      body: String(row.body || ''),
      messageType: String(row.message_type || ''),
      priority: String(row.priority || ''),
      createdAt: String(row.created_at || ''),
      senderProfileId: row.sender_profile_id ? String(row.sender_profile_id) : null,
      senderName: String(row.sender_name || 'System')
    }))
  };
}

export async function markAlertsRead(token:string,items:SeenAlert[]|null){
  const auth=await authenticatedAccess({token});
  if(!auth.ok||!communicationActions(auth.access.permissions,auth.access.disabledFeatures).inbox)
    return {ok:false as const,error:'Not allowed to view communication inbox'};
  const result=await readAlerts(auth.access,items);
  return {ok:true as const,count:result.rowCount};
}

export async function markCommunicationThreadRead(input: {
  token: string;
  threadId: string;
}): Promise<{ ok: true; threadId: string } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  const threadId = String(input.threadId || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  if (!threadId) return { ok: false, error: 'threadId is required' };

  const access = await resolveAccessForToken(token);
  if (!access.ok) return access;
  if (!access.actions.inbox) return { ok: false, error: 'Not allowed to view communication inbox' };

  const result = await db.query(
    `UPDATE communication_inbox
     SET unread_count = 0,
         is_unread = FALSE,
         last_read_at = NOW(),
         updated_at = NOW()
     WHERE profile_id=$1 AND institution_id=$2 AND thread_id=$4
       AND EXISTS (${visibleInbox} AND i.thread_id=$4)`,
    [access.context.profileId,access.context.institutionId,access.allowedCampusIds,threadId]
  );
  if (!result.rowCount) return { ok: false, error: 'Not allowed to update this thread' };
  return { ok: true, threadId };
}

export async function unregisterDevice(token:string,deviceToken:string) {
  const access=await resolveAccessForToken(token);
  if (!access.ok) return access;
  await detachDevice(access.context.institutionId,access.context.accountId,deviceToken);
  return {ok:true as const};
}

export async function registerNotificationDeviceToken(input: {
  token: string;
  platform: 'ANDROID' | 'IOS' | 'WEB';
  deviceToken: string;
  appVersion?: string;
  deviceMetaJson?: Record<string, unknown>;
}): Promise<{ ok: true; profileId: string; platform: string } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  const platform = String(input.platform || '').trim().toUpperCase();
  const deviceToken = String(input.deviceToken || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  if (!['ANDROID', 'IOS', 'WEB'].includes(platform)) return { ok: false, error: 'Invalid platform' };
  if (!deviceToken) return { ok: false, error: 'deviceToken is required' };

  const access = await authenticatedAccess({token});
  if (!access.ok) return access;
  const actor=access.access;
  const enabled=platform!=='WEB' && !actor.isCompanyRole && input.deviceMetaJson?.changes===1;
  const meta={...input.deviceMetaJson,changeRole:actor.roleCode,
    changeScopes:enabled?changeScopes(actor.roleCode,actor.permissions,actor.disabledFeatures):[]};
  await db.query(
    `INSERT INTO notification_device_tokens
      (institution_id, account_id, profile_id, platform, token, app_version, device_meta_json, is_active, last_seen_at, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::jsonb, TRUE, NOW(), NOW(), NOW())
     ON CONFLICT (profile_id, platform, token) DO UPDATE
       SET app_version = EXCLUDED.app_version,
           device_meta_json = EXCLUDED.device_meta_json,
           is_active = TRUE,
           last_seen_at = NOW(),
           updated_at = NOW()`,
    [
      actor.tenantId,
      actor.accountId,
      actor.profileId,
      platform,
      deviceToken,
      String(input.appVersion || '').trim() || null,
      JSON.stringify(meta)
    ]
  );

  return { ok: true, profileId: actor.profileId, platform };
}

export async function listReminderRules(input: {
  token: string;
  campusId?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      rows: Array<{
        ruleId: string;
        campusId: string | null;
        ruleCode: string;
        ruleName: string;
        ruleType: ReminderRuleType;
        triggerTime: string | null;
        notifyMinutesBefore: number;
        targetRoles: string[];
        targetProfileIds: string[];
        isEnabled: boolean;
        configJson: Record<string, unknown>;
      }>;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  const access = await resolveAccessForToken(token, input.campusId);
  if (!access.ok) return access;

  const canManage = access.actions.reminders;
  if (!canManage) return { ok: false, error: 'Not allowed to view reminder rules' };

  const result = await db.query(
    `SELECT
       id::text,
       institution_id::text,
       campus_id::text,
       rule_code,
       rule_name,
       rule_type,
       trigger_time::text,
       notify_minutes_before,
       target_roles,
       target_profile_ids::text[],
       is_enabled,
       config_json
     FROM notification_reminder_rules
     WHERE institution_id = $1::uuid
       AND ($2::uuid IS NULL OR campus_id = $2::uuid)
       AND ((campus_id IS NULL AND $4) OR campus_id=ANY($3::uuid[]))
     ORDER BY is_enabled DESC, rule_name ASC`,
    [access.context.institutionId, String(input.campusId || '').trim() || null,access.allowedCampusIds,access.wholeSchool]
  );

  return {
    ok: true,
    canManage,
    rows: (result.rows as ReminderRuleRow[]).filter(row => access.actions.reminder(row.rule_type)).map((row) => ({
      ruleId: row.id,
      campusId: row.campus_id || null,
      ruleCode: row.rule_code,
      ruleName: row.rule_name,
      ruleType: row.rule_type,
      triggerTime: row.trigger_time || null,
      notifyMinutesBefore: Number(row.notify_minutes_before || 0),
      targetRoles: Array.isArray(row.target_roles) ? row.target_roles : [],
      targetProfileIds: Array.isArray(row.target_profile_ids) ? row.target_profile_ids : [],
      isEnabled: Boolean(row.is_enabled),
      configJson: row.config_json || {}
    }))
  };
}

export async function upsertReminderRule(input: {
  token: string;
  ruleId?: string;
  campusId?: string | null;
  ruleCode: string;
  ruleName: string;
  ruleType: ReminderRuleType;
  triggerTime?: string | null;
  notifyMinutesBefore?: number;
  targetRoles?: string[];
  targetProfileIds?: string[];
  isEnabled?: boolean;
  configJson?: Record<string, unknown>;
}): Promise<
  | {
      ok: true;
      ruleId: string;
      ruleCode: string;
    }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  const access = await resolveAccessForToken(token, input.campusId);
  if (!access.ok) return access;
  if (!access.actions.reminder(input.ruleType)) {
    return { ok: false, error: 'Not allowed to manage reminder rules' };
  }

  const ruleCode = String(input.ruleCode || '').trim().toUpperCase();
  const ruleName = String(input.ruleName || '').trim();
  if (!ruleCode || !ruleName) return { ok: false, error: 'ruleCode and ruleName are required' };
  const targetRoles = normalizeArrayStrings(input.targetRoles).map(normalizeRoleCode);
  const targetProfileIds = normalizeArrayStrings(input.targetProfileIds);
  if (!targetRoles.length && !targetProfileIds.length) {
    return { ok: false, error: 'At least one target role/profile is required' };
  }

  const ruleId = String(input.ruleId || '').trim();
  const triggerTime = String(input.triggerTime || '').trim();
  const campus=input.campusId||null;
  if((!campus&&!access.wholeSchool)||!await validTargets(access.context.institutionId,campus,targetProfileIds))
    return {ok:false,error:'Not allowed to manage this reminder audience'};

  if (ruleId) {
    const changed=await db.query(
      `UPDATE notification_reminder_rules
       SET campus_id = $1::uuid,
           rule_code = $2,
           rule_name = $3,
           rule_type = $4,
           trigger_time = $5::time,
           notify_minutes_before = $6,
           target_roles = $7::text[],
           target_profile_ids = $8::uuid[],
           is_enabled = $9,
           config_json = $10::jsonb,
           updated_by_profile_id = $11::uuid,
           updated_at = NOW()
       WHERE id = $12::uuid
         AND institution_id = $13::uuid
         AND ((campus_id IS NULL AND $14) OR campus_id=ANY($15::uuid[]))`,
      [
        String(input.campusId || '').trim() || null,
        ruleCode,
        ruleName,
        input.ruleType,
        triggerTime || null,
        Math.max(0, Number(input.notifyMinutesBefore || 0)),
        targetRoles,
        targetProfileIds,
        input.isEnabled === undefined ? true : Boolean(input.isEnabled),
        JSON.stringify(input.configJson || {}),
        access.context.profileId,
        ruleId,
        access.context.institutionId,access.wholeSchool,access.allowedCampusIds
      ]
    );
    if(!changed.rowCount)return {ok:false,error:'Not allowed to update this reminder'};
    return { ok: true, ruleId, ruleCode };
  }

  const existing = await db.query(
    `SELECT id::text
     FROM notification_reminder_rules
     WHERE institution_id = $1::uuid
       AND COALESCE(campus_id::text, '') = COALESCE($2::text, '')
       AND rule_code = $3
     LIMIT 1`,
    [access.context.institutionId, String(input.campusId || '').trim() || null, ruleCode]
  );

  if (existing.rowCount) {
    const changed=await db.query(
      `UPDATE notification_reminder_rules
       SET rule_name = $1,
           rule_type = $2,
           trigger_time = $3::time,
           notify_minutes_before = $4,
           target_roles = $5::text[],
           target_profile_ids = $6::uuid[],
           is_enabled = $7,
           config_json = $8::jsonb,
           updated_by_profile_id = $9::uuid,
           updated_at = NOW()
       WHERE id = $10::uuid AND institution_id=$11 AND campus_id IS NOT DISTINCT FROM $12::uuid`,
      [
        ruleName,
        input.ruleType,
        triggerTime || null,
        Math.max(0, Number(input.notifyMinutesBefore || 0)),
        targetRoles,
        targetProfileIds,
        input.isEnabled === undefined ? true : Boolean(input.isEnabled),
        JSON.stringify(input.configJson || {}),
        access.context.profileId,
        existing.rows[0].id,access.context.institutionId,campus
      ]
    );
    if(!changed.rowCount)return {ok:false,error:'Not allowed to update this reminder'};
    return { ok: true, ruleId: String(existing.rows[0].id), ruleCode };
  }

  const created = await db.query(
    `INSERT INTO notification_reminder_rules
      (institution_id, campus_id, rule_code, rule_name, rule_type, trigger_time, notify_minutes_before, target_roles, target_profile_ids, is_enabled, config_json, created_by_profile_id, updated_by_profile_id, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::time, $7, $8::text[], $9::uuid[], $10, $11::jsonb, $12::uuid, $12::uuid, NOW(), NOW())
     RETURNING id::text`,
    [
      access.context.institutionId,
      String(input.campusId || '').trim() || null,
      ruleCode,
      ruleName,
      input.ruleType,
      triggerTime || null,
      Math.max(0, Number(input.notifyMinutesBefore || 0)),
      targetRoles,
      targetProfileIds,
      input.isEnabled === undefined ? true : Boolean(input.isEnabled),
      JSON.stringify(input.configJson || {}),
      access.context.profileId
    ]
  );

  return { ok: true, ruleId: String(created.rows[0].id), ruleCode };
}

function reminderMessageForRule(rule: ReminderRuleRow): { title: string; body: string; notificationCode: string } {
  const name = String(rule.rule_name || rule.rule_code);
  if (rule.rule_type === 'ATTENDANCE_REMINDER') {
    const mins = Math.max(0, Number(rule.notify_minutes_before || 0));
    return {
      title: `Attendance Reminder • ${name}`,
      body: `Attendance window is approaching${mins ? ` in ${mins} minute(s)` : ''}. Please complete attendance on time.`,
      notificationCode: 'ATTENDANCE_REMINDER'
    };
  }
  if (rule.rule_type === 'ATTENDANCE_OVERDUE') {
    return {
      title: `Attendance Overdue • ${name}`,
      body: 'Attendance is pending beyond expected time. Please update immediately.',
      notificationCode: 'ATTENDANCE_OVERDUE'
    };
  }
  if (rule.rule_type === 'PICKUP_REMINDER') {
    return {
      title: `Pickup Reminder • ${name}`,
      body: 'Student pickup time is near. Parent pickup students should be prepared for handoff.',
      notificationCode: 'PARENT_PICKUP_REMINDER'
    };
  }
  return {
    title: `Reminder • ${name}`,
    body: `Reminder triggered for ${name}.`,
    notificationCode: 'GENERAL_ANNOUNCEMENT'
  };
}

export async function runReminderRulesNow(input: {
  token: string;
  campusId?: string;
}): Promise<{ ok: true; triggered: number; details: Array<{ ruleCode: string; recipients: number }> } | { ok: false; error: string }> {
  const token = String(input.token || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  const access = await resolveAccessForToken(token, input.campusId);
  if (!access.ok) return access;
  if (!access.actions.reminders) {
    return { ok: false, error: 'Not allowed to run reminder rules' };
  }

  const rows = await db.query(
    `SELECT
       id::text,
       institution_id::text,
       campus_id::text,
       rule_code,
       rule_name,
       rule_type,
       trigger_time::text,
       notify_minutes_before,
       target_roles,
       target_profile_ids::text[],
       is_enabled,
       config_json
     FROM notification_reminder_rules
     WHERE institution_id = $1::uuid
       AND is_enabled = TRUE
       AND ($2::uuid IS NULL OR campus_id = $2::uuid)
       AND ((campus_id IS NULL AND $4) OR campus_id=ANY($3::uuid[]))
     ORDER BY rule_name ASC`,
    [access.context.institutionId, String(input.campusId || '').trim() || null,access.allowedCampusIds,access.wholeSchool]
  );

  const details: Array<{ ruleCode: string; recipients: number }> = [];
  for (const rule of rows.rows as ReminderRuleRow[]) {
    if (!access.actions.reminder(rule.rule_type)) continue;
    const msg = reminderMessageForRule(rule);
    const sent = await sendCommunicationMessageInternal({
      actor: {
        accountId: access.context.accountId,
        profileId: access.context.profileId,
        institutionId: access.context.institutionId,
        campusId: access.activeProfile.campusId || null,
        roleCode: access.context.roleCode,
        actorName: access.activeProfile.name || ''
      },
      title: msg.title,
      body: msg.body,
      threadType: 'SYSTEM',
      messageType: 'SYSTEM',
      priority: rule.rule_type === 'ATTENDANCE_OVERDUE' ? 'HIGH' : 'NORMAL',
      campusId: rule.campus_id || null,
      targetRoles: Array.isArray(rule.target_roles) ? rule.target_roles : [],
      targetProfileIds: Array.isArray(rule.target_profile_ids) ? rule.target_profile_ids : [],
      notificationCode: msg.notificationCode,
      metaJson: {
        reminderRuleId: rule.id,
        reminderRuleCode: rule.rule_code,
        reminderRuleType: rule.rule_type
      }
    });
    if (sent.ok) details.push({ ruleCode: rule.rule_code, recipients: sent.recipientCount });
    else details.push({ ruleCode: rule.rule_code, recipients: 0 });
  }

  return { ok: true, triggered: details.length, details };
}

export async function sendSosAlert(input: {
  token: string;
  message: string;
  campusId?: string;
  studentId?: string;
  targetRoles?: string[];
  targetProfileIds?: string[];
  pickupRequired?: boolean;
}): Promise<
  | { ok: true; sosAlertId: string; threadId: string; recipientCount: number }
  | { ok: false; error: string }
> {
  const token = String(input.token || '').trim();
  const message = String(input.message || '').trim();
  if (!token) return { ok: false, error: 'Token is required' };
  if (!message) return { ok: false, error: 'SOS message is required' };

  const access = await resolveAccessForToken(token, input.campusId);
  if (!access.ok) return access;
  if (!access.actions.sos) {
    return { ok: false, error: 'Not allowed to send SOS alerts' };
  }

  const studentId = String(input.studentId || '').trim() || null;
  const campus=input.campusId||access.activeProfile.campusId;
  if(!campus||!access.allowedCampusIds.includes(campus))return {ok:false,error:'Not allowed: select an assigned campus'};
  const responders=['PRINCIPAL','CAMPUS_ADMIN','FRONT_DESK','SECURITY','HEALTH_OFFICER'];
  const requested=normalizeArrayStrings(input.targetRoles).map(normalizeRoleCode);
  const roles=requested.length?requested:[...responders,'PARENT'];
  const explicit=normalizeArrayStrings(input.targetProfileIds);
  const audience=await sosRecipients(access.context.institutionId,campus,studentId,access.context.accountId,
    access.context.roleCode,responders);
  if(!audience||roles.some(r=>r!=='PARENT'&&!responders.includes(r))||explicit.some(id=>!audience.some(p=>p.id===id)))
    return {ok:false,error:'Not allowed to use this student or recipient'};
  const targets=[...new Set(audience.filter(p=>roles.includes(p.role_code)||explicit.includes(p.id)).map(p=>p.id))];
  if(!targets.length)return {ok:false,error:'No matching responders or linked parents'};
  const sosRow = await db.query(
    `INSERT INTO sos_alerts
      (institution_id, campus_id, student_id, alert_message, pickup_required, raised_by_account_id, raised_by_profile_id, status, meta_json, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid, $7::uuid, 'OPEN', $8::jsonb, NOW(), NOW())
     RETURNING id::text`,
    [
      access.context.institutionId,
      campus,
      studentId,
      message,
      Boolean(input.pickupRequired),
      access.context.accountId,
      access.context.profileId,
      JSON.stringify({
        actorRole: access.context.roleCode,
        actorName: access.activeProfile.name || ''
      })
    ]
  );
  const sosAlertId = String(sosRow.rows[0].id);

  const sent = await sendCommunicationMessageInternal({
    actor: {
      accountId: access.context.accountId,
      profileId: access.context.profileId,
      institutionId: access.context.institutionId,
      campusId: access.activeProfile.campusId || null,
      roleCode: access.context.roleCode,
      actorName: access.activeProfile.name || ''
    },
    title: 'SOS Alert',
    body: message,
    threadType: 'SYSTEM',
    messageType: 'SYSTEM',
    priority: 'URGENT',
    campusId: campus,
    targetRoles: [],
    targetProfileIds: targets,
    notificationCode: 'SOS_ALERT',
    metaJson: {
      sosAlertId,
      pickupRequired: Boolean(input.pickupRequired)
    }
  });

  if (!sent.ok) return sent;
  return {
    ok: true,
    sosAlertId,
    threadId: sent.threadId,
    recipientCount: sent.recipientCount
  };
}

export async function notificationsServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'notifications-service' };
}
