-- 053_attendance_capabilities_and_mapping.sql
-- Add attendance capability catalog entries and explicit RBAC mapping
-- for newly split Attendance Take/Review workflows.

BEGIN;

-- 1) Product capability rows for attendance feature surfaces.
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('ATTENDANCE_TAKE', 'Attendance Marking', 'ATTENDANCE', 'Take and submit attendance for class sections', TRUE, '{}'::jsonb, 130, TRUE, NOW(), NOW()),
  ('ATTENDANCE_REVIEW', 'Attendance Review', 'ATTENDANCE', 'View and modify previously submitted attendance sessions', TRUE, '{}'::jsonb, 131, TRUE, NOW(), NOW()),
  ('ATTENDANCE_POLICY', 'Attendance Policy', 'ATTENDANCE', 'Configure attendance policy master and course-level attendance mode', TRUE, '{}'::jsonb, 132, TRUE, NOW(), NOW()),
  ('ATTENDANCE_COMPLIANCE', 'Attendance Compliance', 'ATTENDANCE', 'Monitor attendance completion and compliance by staff', TRUE, '{}'::jsonb, 133, TRUE, NOW(), NOW()),
  ('ATTENDANCE_LEAVES', 'Attendance Leave Requests', 'ATTENDANCE', 'Create/review student leave requests and approvals', TRUE, '{}'::jsonb, 134, TRUE, NOW(), NOW()),
  ('ATTENDANCE_PARENT_VIEW', 'Parent Attendance View', 'ATTENDANCE', 'Parent/ward attendance summary and monthly trends', TRUE, '{}'::jsonb, 135, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 2) Ensure product-level feature flags exist (without relying on unique index shape).
UPDATE feature_flags f
SET is_enabled = TRUE,
    config_json = '{}'::jsonb,
    updated_at = NOW()
WHERE f.scope_type = 'PRODUCT'
  AND f.scope_ref_id IS NULL
  AND f.feature_code IN (
    'ATTENDANCE_TAKE',
    'ATTENDANCE_REVIEW',
    'ATTENDANCE_POLICY',
    'ATTENDANCE_COMPLIANCE',
    'ATTENDANCE_LEAVES',
    'ATTENDANCE_PARENT_VIEW'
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
    ('ATTENDANCE_PARENT_VIEW')
) AS x(feature_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = x.feature_code
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);

-- 3) Explicit capability -> permission mapping for traceability in config/RBAC UI.
WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('ATTENDANCE_TAKE', 'attendance.manage'),
    ('ATTENDANCE_REVIEW', 'attendance.view'),
    ('ATTENDANCE_REVIEW', 'attendance.manage'),
    ('ATTENDANCE_POLICY', 'attendance.manage'),
    ('ATTENDANCE_COMPLIANCE', 'attendance.view'),
    ('ATTENDANCE_LEAVES', 'attendance.view'),
    ('ATTENDANCE_LEAVES', 'attendance.manage'),
    ('ATTENDANCE_PARENT_VIEW', 'attendance.view')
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
    ('ATTENDANCE_PARENT_VIEW', 'attendance.view')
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
