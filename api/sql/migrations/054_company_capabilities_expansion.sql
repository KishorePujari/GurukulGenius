-- 054_company_capabilities_expansion.sql
-- Expands software capability catalog for company_config page coverage.
-- 1) Adds explicit capabilities for implemented module surfaces.
-- 2) Backfills any existing feature_flags not yet represented in product_capabilities.
-- 3) Adds explicit capability -> permission mappings for traceability in config/RBAC UIs.

BEGIN;

-- 0) Ensure required permissions exist for capability mapping.
INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('users.view', 'View Users', 'SECURITY', TRUE, NOW(), NOW()),
  ('users.manage', 'Manage Users', 'SECURITY', TRUE, NOW(), NOW()),
  ('communication.view', 'View Communication Inbox', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('communication.send', 'Send Communication Messages', 'NOTIFICATIONS', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 1) Explicit capability rows for implemented pages/modules.
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('USERS_MANAGEMENT', 'Users Management', 'SECURITY', 'Manage users, role assignment and campus access', TRUE, '{}'::jsonb, 200, TRUE, NOW(), NOW()),
  ('STUDENT_MANAGEMENT', 'Student Management', 'STUDENTS', 'Manage student admissions, profiles and records', TRUE, '{}'::jsonb, 210, TRUE, NOW(), NOW()),
  ('MASTER_DATA_MANAGEMENT', 'Master Data Management', 'MASTERS', 'Manage boards, countries, states, courses, subjects, qualifications, departments, designations and academic years', TRUE, '{}'::jsonb, 220, TRUE, NOW(), NOW()),
  ('ACADEMICS_MANAGEMENT', 'Academics Management', 'ACADEMICS', 'Manage class sections, class roles and section-staff assignments', TRUE, '{}'::jsonb, 230, TRUE, NOW(), NOW()),
  ('WORKFLOW_APPROVALS', 'Workflow Approvals', 'HR', 'Review and approve institution workflow submissions', TRUE, '{}'::jsonb, 240, TRUE, NOW(), NOW()),
  ('LEAVE_POLICY_MANAGEMENT', 'Leave Policy Management', 'HR', 'Manage institution leave policies and leave configuration', TRUE, '{}'::jsonb, 250, TRUE, NOW(), NOW()),
  ('PAYROLL_MANAGEMENT', 'Payroll Management', 'PAYROLL', 'Manage salary settings and payroll processing', TRUE, '{}'::jsonb, 260, TRUE, NOW(), NOW()),
  ('FEES_MANAGEMENT', 'Fees Management', 'FEES', 'Manage fee setup and collections', TRUE, '{}'::jsonb, 270, TRUE, NOW(), NOW()),
  ('TRANSPORT_MANAGEMENT', 'Transport Management', 'TRANSPORT', 'Manage transport routes and operations', TRUE, '{}'::jsonb, 280, TRUE, NOW(), NOW()),
  ('NOTIFICATIONS_CENTER', 'Notifications Center', 'NOTIFICATIONS', 'Manage communication templates, reminders, delivery reports and notification operations', TRUE, '{}'::jsonb, 290, TRUE, NOW(), NOW()),
  ('COMMUNICATION_CENTER', 'Communication Center', 'COMMUNICATION', 'Manage circulars, homework and direct messaging communication flows', TRUE, '{}'::jsonb, 300, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 2) Ensure PRODUCT scope flags exist for explicit capabilities.
UPDATE feature_flags f
SET is_enabled = TRUE,
    config_json = COALESCE(f.config_json, '{}'::jsonb),
    updated_at = NOW()
WHERE f.scope_type = 'PRODUCT'
  AND f.scope_ref_id IS NULL
  AND f.feature_code IN (
    'USERS_MANAGEMENT',
    'STUDENT_MANAGEMENT',
    'MASTER_DATA_MANAGEMENT',
    'ACADEMICS_MANAGEMENT',
    'WORKFLOW_APPROVALS',
    'LEAVE_POLICY_MANAGEMENT',
    'PAYROLL_MANAGEMENT',
    'FEES_MANAGEMENT',
    'TRANSPORT_MANAGEMENT',
    'NOTIFICATIONS_CENTER',
    'COMMUNICATION_CENTER'
  );

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT x.feature_code, 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()
FROM (
  VALUES
    ('USERS_MANAGEMENT'),
    ('STUDENT_MANAGEMENT'),
    ('MASTER_DATA_MANAGEMENT'),
    ('ACADEMICS_MANAGEMENT'),
    ('WORKFLOW_APPROVALS'),
    ('LEAVE_POLICY_MANAGEMENT'),
    ('PAYROLL_MANAGEMENT'),
    ('FEES_MANAGEMENT'),
    ('TRANSPORT_MANAGEMENT'),
    ('NOTIFICATIONS_CENTER'),
    ('COMMUNICATION_CENTER')
) AS x(feature_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = x.feature_code
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);

-- 3) Backfill capability catalog from existing PRODUCT feature flags
--    (covers legacy dotted codes like notifications.* and any newly introduced flags).
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
SELECT
  ff.feature_code,
  INITCAP(REPLACE(REPLACE(ff.feature_code, '.', ' '), '_', ' ')) AS feature_name,
  CASE
    WHEN ff.feature_code ILIKE 'notifications.%' THEN 'NOTIFICATIONS'
    WHEN ff.feature_code ILIKE 'communication.%' THEN 'COMMUNICATION'
    WHEN ff.feature_code ILIKE 'attendance.%' THEN 'ATTENDANCE'
    WHEN ff.feature_code ILIKE 'fees.%' THEN 'FEES'
    WHEN ff.feature_code ILIKE 'transport.%' THEN 'TRANSPORT'
    WHEN ff.feature_code ILIKE 'students.%' THEN 'STUDENTS'
    WHEN ff.feature_code ILIKE 'academics.%' THEN 'ACADEMICS'
    WHEN ff.feature_code ILIKE 'masters.%' THEN 'MASTERS'
    WHEN ff.feature_code ILIKE 'hr.%' THEN 'HR'
    WHEN ff.feature_code ILIKE 'payroll.%' THEN 'PAYROLL'
    ELSE 'GENERAL'
  END AS module_code,
  'Auto-registered from feature flag catalog' AS description,
  TRUE AS allow_institution_override,
  '{}'::jsonb AS default_config_json,
  900 + ROW_NUMBER() OVER (ORDER BY ff.feature_code) AS sort_order,
  TRUE AS is_active,
  NOW(),
  NOW()
FROM (
  SELECT DISTINCT feature_code
  FROM feature_flags
  WHERE scope_type = 'PRODUCT'
    AND scope_ref_id IS NULL
) ff
LEFT JOIN product_capabilities pc
  ON pc.feature_code = ff.feature_code
WHERE pc.id IS NULL;

-- 4) Explicit capability -> permission mappings.
WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('USERS_MANAGEMENT', 'users.view'),
    ('USERS_MANAGEMENT', 'users.manage'),

    ('STUDENT_MANAGEMENT', 'students.view'),
    ('STUDENT_MANAGEMENT', 'students.manage'),

    ('MASTER_DATA_MANAGEMENT', 'masters.view'),
    ('MASTER_DATA_MANAGEMENT', 'masters.manage'),

    ('ACADEMICS_MANAGEMENT', 'academics.view'),
    ('ACADEMICS_MANAGEMENT', 'academics.manage'),

    ('WORKFLOW_APPROVALS', 'hr.view'),
    ('WORKFLOW_APPROVALS', 'hr.manage'),

    ('LEAVE_POLICY_MANAGEMENT', 'hr.view'),
    ('LEAVE_POLICY_MANAGEMENT', 'hr.manage'),

    ('PAYROLL_MANAGEMENT', 'payroll.view'),
    ('PAYROLL_MANAGEMENT', 'payroll.manage'),

    ('FEES_MANAGEMENT', 'fees.view'),
    ('FEES_MANAGEMENT', 'fees.manage'),

    ('TRANSPORT_MANAGEMENT', 'transport.view'),
    ('TRANSPORT_MANAGEMENT', 'transport.manage'),

    ('NOTIFICATIONS_CENTER', 'notifications.view'),
    ('NOTIFICATIONS_CENTER', 'notifications.manage'),

    ('COMMUNICATION_CENTER', 'communication.view'),
    ('COMMUNICATION_CENTER', 'communication.send')
),
resolved AS (
  SELECT
    c.id AS capability_id,
    p.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities c
    ON c.feature_code = wm.feature_code
   AND c.is_active = TRUE
  JOIN rbac_permissions p
    ON p.permission_code = wm.permission_code
   AND p.is_active = TRUE
)
UPDATE capability_permission_map m
SET is_active = TRUE,
    updated_at = NOW()
FROM resolved r
WHERE m.capability_id = r.capability_id
  AND m.permission_id = r.permission_id;

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('USERS_MANAGEMENT', 'users.view'),
    ('USERS_MANAGEMENT', 'users.manage'),

    ('STUDENT_MANAGEMENT', 'students.view'),
    ('STUDENT_MANAGEMENT', 'students.manage'),

    ('MASTER_DATA_MANAGEMENT', 'masters.view'),
    ('MASTER_DATA_MANAGEMENT', 'masters.manage'),

    ('ACADEMICS_MANAGEMENT', 'academics.view'),
    ('ACADEMICS_MANAGEMENT', 'academics.manage'),

    ('WORKFLOW_APPROVALS', 'hr.view'),
    ('WORKFLOW_APPROVALS', 'hr.manage'),

    ('LEAVE_POLICY_MANAGEMENT', 'hr.view'),
    ('LEAVE_POLICY_MANAGEMENT', 'hr.manage'),

    ('PAYROLL_MANAGEMENT', 'payroll.view'),
    ('PAYROLL_MANAGEMENT', 'payroll.manage'),

    ('FEES_MANAGEMENT', 'fees.view'),
    ('FEES_MANAGEMENT', 'fees.manage'),

    ('TRANSPORT_MANAGEMENT', 'transport.view'),
    ('TRANSPORT_MANAGEMENT', 'transport.manage'),

    ('NOTIFICATIONS_CENTER', 'notifications.view'),
    ('NOTIFICATIONS_CENTER', 'notifications.manage'),

    ('COMMUNICATION_CENTER', 'communication.view'),
    ('COMMUNICATION_CENTER', 'communication.send')
),
resolved AS (
  SELECT
    c.id AS capability_id,
    p.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities c
    ON c.feature_code = wm.feature_code
   AND c.is_active = TRUE
  JOIN rbac_permissions p
    ON p.permission_code = wm.permission_code
   AND p.is_active = TRUE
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
