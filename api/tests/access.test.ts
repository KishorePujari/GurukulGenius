import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function browserContext() {
  return { window: { addEventListener() {} }, document: { addEventListener() {} },
    navigator: {}, localStorage: { getItem: () => null } };
}
import { sharedBinding, communicationActions } from '../src/services/feature-policy.js';
import assert from 'node:assert/strict';
import { attendanceBlocked, attendanceFeatures, effectiveFlag, featureEnabled, hrBlocked, hrFeatures } from '../src/services/feature-policy.js';

test('account, role and override administration have separate gates', () => {
  const script = readFileSync(new URL('../../web/shell.js', import.meta.url), 'utf8');
  const shell = runInNewContext(script.replace('window.GGShell = {',
    'return {state, isItemAllowedByPermission, normalizeFeatureFlags}; window.GGShell = {'),
    browserContext());
  shell.state.permissionsLoaded = true;
  const pages = [
    ['users', 'users.manage', 'USERS_MANAGEMENT'],
    ['rbac_matrix_institution', 'rbac.manage', 'ROLE_ACCESS_CONTROL'],
    ['user_access_overrides', 'functionality.override', 'USER_ACCESS_OVERRIDES']
  ];
  for (const [page, permission, featureCode] of pages) {
    shell.state.activePermissions = [permission];
    shell.state.activeFeatureFlags = {};
    for (const [key] of pages) assert.equal(shell.isItemAllowedByPermission({ key }), key === page);
    shell.state.activeFeatureFlags = shell.normalizeFeatureFlags([{ featureCode, isEnabled: false }]);
    assert.equal(shell.isItemAllowedByPermission({ key: page }), false);
    assert.equal(sharedBinding(featureCode, permission), false);
  }
  assert.equal(sharedBinding('ROLE_ACCESS_CONTROL', 'users.manage'), true);
  assert.equal(sharedBinding('CUSTOM', 'users.manage'), false);
});

test('communication uses independent publish, broadcast, reminder and SOS actions', () => {
  const parent = communicationActions(['communication.view', 'communication.send'], new Set());
  assert.equal(parent.inbox, true);
  assert.equal(parent.compose || parent.sos || parent.reminders, false);
  assert.equal(communicationActions(['access_control.manage'], new Set()).inbox, false);
  const grants = ['notifications.manage', 'communication.sos.send'];
  const blocked = new Set(['COMMUNICATION_HOMEWORK', 'PARENT_PICKUP_ALERTS', 'SOS_ALERTS']);
  const actions = communicationActions(grants, blocked);
  assert.equal(actions.inbox && actions.compose && actions.message('CIRCULAR'), true);
  assert.equal(actions.message('HOMEWORK'), false);
  assert.equal(actions.reminder('PICKUP_REMINDER'), false);
  assert.equal(actions.reminder('ATTENDANCE_REMINDER'), true);
  assert.equal(actions.sos, false);
  for (const center of ['COMMUNICATION_CENTER', 'NOTIFICATIONS_CENTER']) {
    const denied = communicationActions(grants, new Set([center]));
    assert.equal(denied.inbox || denied.compose || denied.reminders || denied.sos, false);
  }
});

test('HR workflow switches agree with the sidebar and preserve shared lookups', () => {
  const script = readFileSync(new URL('../../web/shell.js', import.meta.url), 'utf8');
  const shell = runInNewContext(script.replace('window.GGShell = {',
    'return {state, isItemAllowedByPermission, normalizeFeatureFlags}; window.GGShell = {'),
    browserContext());
  shell.state.permissionsLoaded = true;
  const pages = {
    STAFF_MANAGEMENT: 'staff_settings', HR_SETTINGS: 'hr_settings',
    WORKFLOW_APPROVALS: 'workflow_approvals', LEAVE_POLICY_MANAGEMENT: 'leave_policy'
  };
  for (const disabled of hrFeatures) {
    shell.state.activeFeatureFlags = shell.normalizeFeatureFlags([{ featureCode: disabled, isEnabled: false }]);
    for (const feature of hrFeatures) {
      const key = pages[feature];
      assert.equal(hrBlocked(new Set([disabled]), [feature]), feature === disabled);
      shell.state.activePermissions = ['hr.manage'];
      assert.equal(shell.isItemAllowedByPermission({ key }), feature !== disabled);
      shell.state.activePermissions = ['payroll.manage', 'access_control.manage'];
      assert.equal(shell.isItemAllowedByPermission({ key }), false);
      shell.state.activePermissions = ['hr.view'];
      assert.equal(shell.isItemAllowedByPermission({ key }),
        feature !== disabled && ['staff_settings', 'leave_policy'].includes(key));
    }
    assert.equal(hrBlocked(new Set([disabled]), hrFeatures), false);
  }
  assert.equal(hrBlocked(new Set(hrFeatures), hrFeatures), true);
});

test('attendance switches isolate writes and preserve shared session reads', () => {
  for (const feature of attendanceFeatures) {
    const disabled = new Set([feature]);
    for (const owner of attendanceFeatures) {
      assert.equal(attendanceBlocked(disabled, [owner]), owner === feature);
    }
    assert.equal(attendanceBlocked(disabled, attendanceFeatures), false);
  }
  const shared = ['ATTENDANCE_TAKE', 'ATTENDANCE_REVIEW'] as const;
  assert.equal(attendanceBlocked(new Set(['ATTENDANCE_TAKE']), shared), false);
  assert.equal(attendanceBlocked(new Set(shared), shared), true);
  assert.equal(attendanceBlocked(new Set(['ATTENDANCE_MANAGEMENT']), shared), true);
});
import { applyInstitutionRoleOverrides, applyPermissionOverrides } from '../src/services/tenant-access-service.js';

test('shell respects empty effective permissions and disabled flags', () => {
  const script = readFileSync(new URL('../../web/shell.js', import.meta.url), 'utf8');
  const shell = runInNewContext(script.replace('window.GGShell = {',
    'return {state, isItemAllowedByPermission, normalizeFeatureFlags}; window.GGShell = {'),
    browserContext());
  const allowed = () => shell.isItemAllowedByPermission({ key: 'notice_board' });
  shell.state.activeProfile = { permissions: ['noticeboard.view'] };
  assert.equal(allowed(), false);
  shell.state.permissionsLoaded = true;
  assert.equal(allowed(), false);
  shell.state.activePermissions = ['noticeboard.view'];
  assert.equal(allowed(), true);
  shell.state.activeFeatureFlags = shell.normalizeFeatureFlags([{ featureCode: 'DIGITAL_NOTICE_BOARD', isEnabled: false }]);
  assert.equal(allowed(), false);
});

test('class sections require academic access, independently of homework', () => {
  const script = readFileSync(new URL('../../web/shell.js', import.meta.url), 'utf8');
  const shell = runInNewContext(script.replace('window.GGShell = {',
    'return {state, isItemAllowedByPermission, normalizeFeatureFlags}; window.GGShell = {'),
    browserContext());
  const allowed = () => shell.isItemAllowedByPermission({ key: 'class_sections' });
  shell.state.permissionsLoaded = true;
  shell.state.activePermissions = ['access_control.manage'];
  assert.equal(allowed(), false);
  shell.state.activeFeatureFlags = shell.normalizeFeatureFlags([{ featureCode: 'HOMEWORK', isEnabled: false }]);
  for (const p of ['academics.view', 'academics.manage']) {
    shell.state.activePermissions = [p];
    assert.equal(allowed(), true);
  }
  shell.state.activeFeatureFlags = shell.normalizeFeatureFlags([{ featureCode: 'ACADEMICS_MANAGEMENT', isEnabled: false }]);
  assert.equal(allowed(), false);
});

test('product, school and campus deny independently, missing settings inherit', () => {
  const flags = [true, false, null];
  for (const product of flags) for (const school of flags) for (const campus of flags) {
    assert.equal(featureEnabled(product, school, campus), ![product, school, campus].includes(false));
    assert.equal(featureEnabled(product, school, campus, false), product !== false && campus !== false);
  }
});

test('two schools and two campuses retain independent restrictions', () => {
  const schools = [false, true];
  const campuses = [false, true];
  assert.deepEqual(schools.map(s => campuses.map(c => featureEnabled(true, s, c))),
    [[false, false], [false, true]]);
});

test('snapshot reports the blocking scope regardless of input order', () => {
  const rows = [
    { scope_type: 'CAMPUS', is_enabled: true },
    { scope_type: 'INSTITUTION', is_enabled: false },
    { scope_type: 'PRODUCT', is_enabled: false }
  ] as const;
  assert.equal(effectiveFlag([...rows])?.scope_type, 'PRODUCT');
  assert.equal(effectiveFlag(rows.slice(0, 2))?.scope_type, 'INSTITUTION');
});

test('school denial survives conflicting roles and account grant', () => {
  const permissionCode = 'homework.manage';
  for (const order of [[true, false], [false, true]]) {
    const denied = new Set<string>();
    const role = applyInstitutionRoleOverrides(new Set([permissionCode]), denied,
      order.map(isAllowed => ({ permissionCode, isAllowed })));
    const user = applyPermissionOverrides(role, denied, [{ permissionCode, effect: 'ALLOW' }]);
    assert.equal(user.size, 0);
  }
});

test('revocation wins without changing another account', () => {
  const permissionCode = 'attendance.view';
  const role = new Set([permissionCode]);
  const user = applyPermissionOverrides(role, new Set(), [{ permissionCode, effect: 'REVOKE' }]);
  assert.equal(user.size, 0);
  assert.equal(role.has(permissionCode), true);
});
