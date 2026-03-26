-- 070_capability_backfill_and_permission_mapping_guard.sql
-- Backfill missing capability catalog rows and permission mappings so
-- capability pages stay complete and onboarding checks can be strict.

BEGIN;

-- 1) Ensure key capability rows exist for attendance + core platform surfaces.
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('ATTENDANCE_TAKE', 'Attendance Marking', 'ATTENDANCE', 'Take and submit attendance for class sections', TRUE, '{}'::jsonb, 130, TRUE, NOW(), NOW()),
  ('ATTENDANCE_REVIEW', 'Attendance Review', 'ATTENDANCE', 'View and modify previously submitted attendance sessions', TRUE, '{}'::jsonb, 131, TRUE, NOW(), NOW()),
  ('ATTENDANCE_POLICY', 'Attendance Policy', 'ATTENDANCE', 'Configure attendance policy master and course-level attendance mode', TRUE, '{}'::jsonb, 132, TRUE, NOW(), NOW()),
  ('ATTENDANCE_COMPLIANCE', 'Attendance Compliance', 'ATTENDANCE', 'Monitor attendance completion and compliance by staff', TRUE, '{}'::jsonb, 133, TRUE, NOW(), NOW()),
  ('ATTENDANCE_LEAVES', 'Attendance Leave Requests', 'ATTENDANCE', 'Create/review student leave requests and approvals', TRUE, '{}'::jsonb, 134, TRUE, NOW(), NOW()),
  ('ATTENDANCE_PARENT_VIEW', 'Parent Attendance View', 'ATTENDANCE', 'Parent/ward attendance summary and monthly trends', TRUE, '{}'::jsonb, 135, TRUE, NOW(), NOW()),
  ('DASHBOARD', 'Dashboard', 'GENERAL', 'Home dashboard visibility and controls', TRUE, '{}'::jsonb, 90, TRUE, NOW(), NOW()),
  ('SYNC_TELEMETRY', 'Sync Telemetry', 'GENERAL', 'Telemetry and sync monitoring controls', FALSE, '{}'::jsonb, 91, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 2) Ensure PRODUCT feature flags exist (do not rely on partial index shape).
UPDATE feature_flags f
SET is_enabled = TRUE,
    config_json = COALESCE(f.config_json, '{}'::jsonb),
    updated_at = NOW()
WHERE f.scope_type = 'PRODUCT'
  AND f.scope_ref_id IS NULL
  AND f.feature_code IN (
    'ATTENDANCE_TAKE',
    'ATTENDANCE_REVIEW',
    'ATTENDANCE_POLICY',
    'ATTENDANCE_COMPLIANCE',
    'ATTENDANCE_LEAVES',
    'ATTENDANCE_PARENT_VIEW',
    'DASHBOARD',
    'SYNC_TELEMETRY'
  );

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT x.feature_code, 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()
FROM (
  VALUES
    ('ATTENDANCE_TAKE'),
    ('ATTENDANCE_REVIEW'),
    ('ATTENDANCE_POLICY'),
    ('ATTENDANCE_COMPLIANCE'),
    ('ATTENDANCE_LEAVES'),
    ('ATTENDANCE_PARENT_VIEW'),
    ('DASHBOARD'),
    ('SYNC_TELEMETRY')
) AS x(feature_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = x.feature_code
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);

-- 3) Normalize legacy communication capability aliases to canonical codes.
WITH aliases(old_code, new_code) AS (
  VALUES
    ('communication.circular', 'COMMUNICATION_CIRCULAR'),
    ('communication.direct_message', 'COMMUNICATION_DIRECT_MESSAGE'),
    ('communication.homework', 'COMMUNICATION_HOMEWORK')
),
resolved AS (
  SELECT
    old_pc.id AS old_capability_id,
    new_pc.id AS new_capability_id
  FROM aliases a
  JOIN product_capabilities old_pc
    ON old_pc.feature_code = a.old_code
  JOIN product_capabilities new_pc
    ON new_pc.feature_code = a.new_code
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT
  r.new_capability_id,
  m.permission_id,
  TRUE,
  NOW(),
  NOW()
FROM capability_permission_map m
JOIN resolved r
  ON r.old_capability_id = m.capability_id
WHERE NOT EXISTS (
  SELECT 1
  FROM capability_permission_map x
  WHERE x.capability_id = r.new_capability_id
    AND x.permission_id = m.permission_id
);

WITH aliases(old_code, new_code) AS (
  VALUES
    ('communication.circular', 'COMMUNICATION_CIRCULAR'),
    ('communication.direct_message', 'COMMUNICATION_DIRECT_MESSAGE'),
    ('communication.homework', 'COMMUNICATION_HOMEWORK')
),
resolved AS (
  SELECT
    old_pc.id AS old_capability_id
  FROM aliases a
  JOIN product_capabilities old_pc
    ON old_pc.feature_code = a.old_code
)
DELETE FROM capability_permission_map m
USING resolved r
WHERE m.capability_id = r.old_capability_id;

UPDATE product_capabilities pc
SET is_active = FALSE,
    updated_at = NOW()
WHERE pc.feature_code IN ('communication.circular', 'communication.direct_message', 'communication.homework');

DELETE FROM feature_flags f
WHERE f.scope_type = 'PRODUCT'
  AND f.scope_ref_id IS NULL
  AND f.feature_code IN ('communication.circular', 'communication.direct_message', 'communication.homework');

-- 4) Backfill permission mapping for active permissions missing capability map.
WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('ATTENDANCE_TAKE', 'attendance.manage'),
    ('ATTENDANCE_REVIEW', 'attendance.view'),
    ('ATTENDANCE_REVIEW', 'attendance.manage'),
    ('ATTENDANCE_POLICY', 'attendance.manage'),
    ('ATTENDANCE_COMPLIANCE', 'attendance.view'),
    ('ATTENDANCE_LEAVES', 'attendance.view'),
    ('ATTENDANCE_LEAVES', 'attendance.manage'),
    ('ATTENDANCE_PARENT_VIEW', 'attendance.view'),
    ('ROLE_ACCESS_CONTROL', 'capability.institution.manage'),
    ('DASHBOARD', 'dashboard.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.ack.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.broadcast'),
    ('NOTIFICATIONS_CENTER', 'notifications.policy.institution.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.preferences.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.reports.view'),
    ('NOTIFICATIONS_CENTER', 'notifications.send'),
    ('NOTIFICATIONS_CENTER', 'notifications.templates.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.user.manage'),
    ('BOT_ASSISTANT', 'support.bot.use'),
    ('BOT_ASSISTANT', 'support.manage'),
    ('BOT_ASSISTANT', 'support.view'),
    ('SYNC_TELEMETRY', 'sync_telemetry.view'),
    ('SYNC_TELEMETRY', 'sync_telemetry.manage')
),
resolved AS (
  SELECT
    pc.id AS capability_id,
    rp.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities pc
    ON pc.feature_code = wm.feature_code
   AND pc.is_active = TRUE
  JOIN rbac_permissions rp
    ON rp.permission_code = wm.permission_code
   AND rp.is_active = TRUE
)
UPDATE capability_permission_map m
SET is_active = TRUE,
    updated_at = NOW()
FROM resolved r
WHERE m.capability_id = r.capability_id
  AND m.permission_id = r.permission_id;

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('ATTENDANCE_TAKE', 'attendance.manage'),
    ('ATTENDANCE_REVIEW', 'attendance.view'),
    ('ATTENDANCE_REVIEW', 'attendance.manage'),
    ('ATTENDANCE_POLICY', 'attendance.manage'),
    ('ATTENDANCE_COMPLIANCE', 'attendance.view'),
    ('ATTENDANCE_LEAVES', 'attendance.view'),
    ('ATTENDANCE_LEAVES', 'attendance.manage'),
    ('ATTENDANCE_PARENT_VIEW', 'attendance.view'),
    ('ROLE_ACCESS_CONTROL', 'capability.institution.manage'),
    ('DASHBOARD', 'dashboard.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.ack.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.broadcast'),
    ('NOTIFICATIONS_CENTER', 'notifications.policy.institution.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.preferences.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.reports.view'),
    ('NOTIFICATIONS_CENTER', 'notifications.send'),
    ('NOTIFICATIONS_CENTER', 'notifications.templates.manage'),
    ('NOTIFICATIONS_CENTER', 'notifications.user.manage'),
    ('BOT_ASSISTANT', 'support.bot.use'),
    ('BOT_ASSISTANT', 'support.manage'),
    ('BOT_ASSISTANT', 'support.view'),
    ('SYNC_TELEMETRY', 'sync_telemetry.view'),
    ('SYNC_TELEMETRY', 'sync_telemetry.manage')
),
resolved AS (
  SELECT
    pc.id AS capability_id,
    rp.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities pc
    ON pc.feature_code = wm.feature_code
   AND pc.is_active = TRUE
  JOIN rbac_permissions rp
    ON rp.permission_code = wm.permission_code
   AND rp.is_active = TRUE
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT
  r.capability_id,
  r.permission_id,
  TRUE,
  NOW(),
  NOW()
FROM resolved r
WHERE NOT EXISTS (
  SELECT 1
  FROM capability_permission_map m
  WHERE m.capability_id = r.capability_id
    AND m.permission_id = r.permission_id
);

COMMIT;
