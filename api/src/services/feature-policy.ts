type Scope = 'PRODUCT' | 'INSTITUTION' | 'CAMPUS';
type Flag = { scope_type: Scope; is_enabled: boolean };

// Only ignore known shared bindings. Custom capability denials still apply.
export function sharedBinding(feature: string, permission: string) {
  if (['users.view', 'users.manage'].includes(permission)) {
    return ['ROLE_ACCESS_CONTROL', 'USER_ACCESS_OVERRIDES'].includes(feature);
  }
  if (['communication.view', 'communication.send'].includes(permission)) {
    return ['COMMUNICATION_HOMEWORK', 'COMMUNICATION_CIRCULAR', 'COMMUNICATION_DIRECT_MESSAGE'].includes(feature);
  }
  return permission === 'communication.reminder.manage' &&
    ['ATTENDANCE_REMINDER_ENGINE', 'PARENT_PICKUP_ALERTS'].includes(feature);
}

export function communicationActions(permissions: string[], disabled: ReadonlySet<string>) {
  const has = (...codes: string[]) => codes.some(code => permissions.includes(code));
  const enabled = (code: string) => !disabled.has(code);
  const center = enabled('COMMUNICATION_CENTER') && enabled('NOTIFICATIONS_CENTER');
  const inbox = center && has('communication.view', 'communication.send', 'notifications.view', 'notifications.manage');
  const send = inbox && has('communication.send', 'notifications.manage', 'notifications.broadcast');
  const reminders = inbox && has('communication.reminder.manage', 'notifications.manage');
  return {
    inbox, send, reminders,
    compose: send && has('notifications.broadcast', 'notifications.manage'),
    sos: inbox && enabled('SOS_ALERTS') && has('communication.sos.send'),
    message: (kind: string) => send && enabled(({
      DIRECT: 'COMMUNICATION_DIRECT_MESSAGE', CIRCULAR: 'COMMUNICATION_CIRCULAR', HOMEWORK: 'COMMUNICATION_HOMEWORK'
    } as Record<string, string>)[kind] || 'COMMUNICATION_CENTER'),
    reminder: (kind: string) => reminders && (kind === 'CUSTOM' ||
      enabled(kind === 'PICKUP_REMINDER' ? 'PARENT_PICKUP_ALERTS' : 'ATTENDANCE_REMINDER_ENGINE'))
  };
}

export const hrFeatures = ['STAFF_MANAGEMENT', 'HR_SETTINGS', 'LEAVE_POLICY_MANAGEMENT', 'WORKFLOW_APPROVALS'] as const;
export type HrFeature = typeof hrFeatures[number];

export function hrBlocked(disabled: Set<string>, owners: readonly HrFeature[]) {
  return owners.every(code => disabled.has(code));
}

export const attendanceFeatures = [
  'ATTENDANCE_TAKE', 'ATTENDANCE_REVIEW', 'ATTENDANCE_POLICY',
  'ATTENDANCE_COMPLIANCE', 'ATTENDANCE_PARENT_VIEW', 'ATTENDANCE_LEAVES'
] as const;
export type AttendanceFeature = typeof attendanceFeatures[number];

// Shared RBAC grants are retained for other screens. A shared read endpoint
// can serve more than one workflow, so deny it when all its owners are off.
export function attendanceBlocked(disabled: Set<string>, owners: readonly AttendanceFeature[]) {
  return disabled.has('ATTENDANCE_MANAGEMENT') ||
    owners.every(code => disabled.has(code));
}

// Missing flags inherit. The first applicable denial is authoritative.
export function effectiveFlag<T extends Flag>(rows: T[], allowInstitution = true): T | undefined {
  let selected: T | undefined;
  for (const scope of ['PRODUCT', 'INSTITUTION', 'CAMPUS'] as const) {
    if (scope === 'INSTITUTION' && !allowInstitution) continue;
    const row = rows.find(item => item.scope_type === scope);
    if (!row) continue;
    if (!row.is_enabled) return row;
    selected = row;
  }
  return selected;
}

export function featureEnabled(product?: boolean | null, institution?: boolean | null,
  campus?: boolean | null, allowInstitution = true): boolean {
  return effectiveFlag([
    { scope_type: 'PRODUCT', is_enabled: product ?? true },
    { scope_type: 'INSTITUTION', is_enabled: institution ?? true },
    { scope_type: 'CAMPUS', is_enabled: campus ?? true }
  ], allowInstitution)?.is_enabled === true;
}
