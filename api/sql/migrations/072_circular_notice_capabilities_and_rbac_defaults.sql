-- 072_circular_notice_capabilities_and_rbac_defaults.sql
-- Adds Circulars + Digital Notice Board capability registration with
-- granular circular.* and notice.* permission defaults.

BEGIN;

-- 1) Permission catalog: circular.* + notice.*
INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('circular.view', 'View Circulars', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('circular.create', 'Create Circulars', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('circular.publish', 'Publish Circulars', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('circular.acknowledge', 'Acknowledge Circulars', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('circular.analytics', 'View Circular Analytics', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('circular.manage', 'Manage Circulars', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('notice.view', 'View Notice Board', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('notice.create', 'Create Notice Board Posts', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('notice.publish', 'Publish Notice Board Posts', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('notice.acknowledge', 'Acknowledge Notices', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('notice.analytics', 'View Notice Analytics', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('notice.manage', 'Manage Notice Board', 'COMMUNICATION', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 2) Capability registry entries
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('CIRCULARS', 'Circulars', 'COMMUNICATION', 'Circular publishing, acknowledgement and compliance analytics', TRUE, '{}'::jsonb, 242, TRUE, NOW(), NOW()),
  ('DIGITAL_NOTICE_BOARD', 'Digital Notice Board', 'COMMUNICATION', 'Notice board publishing and reader acknowledgement', TRUE, '{}'::jsonb, 243, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 3) Product scope feature flags for new capabilities
UPDATE feature_flags
SET is_enabled = TRUE,
    config_json = COALESCE(config_json, '{}'::jsonb),
    updated_at = NOW()
WHERE scope_type = 'PRODUCT'
  AND scope_ref_id IS NULL
  AND feature_code IN ('CIRCULARS', 'DIGITAL_NOTICE_BOARD');

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT x.feature_code, 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()
FROM (
  VALUES
    ('CIRCULARS'),
    ('DIGITAL_NOTICE_BOARD')
) AS x(feature_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = x.feature_code
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);

-- 4) Capability -> permission mapping
WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('CIRCULARS', 'circular.view'),
    ('CIRCULARS', 'circular.create'),
    ('CIRCULARS', 'circular.publish'),
    ('CIRCULARS', 'circular.acknowledge'),
    ('CIRCULARS', 'circular.analytics'),
    ('CIRCULARS', 'circular.manage'),
    ('DIGITAL_NOTICE_BOARD', 'notice.view'),
    ('DIGITAL_NOTICE_BOARD', 'notice.create'),
    ('DIGITAL_NOTICE_BOARD', 'notice.publish'),
    ('DIGITAL_NOTICE_BOARD', 'notice.acknowledge'),
    ('DIGITAL_NOTICE_BOARD', 'notice.analytics'),
    ('DIGITAL_NOTICE_BOARD', 'notice.manage')
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id, p.id, TRUE, NOW(), NOW()
FROM wanted_map wm
JOIN product_capabilities c
  ON c.feature_code = wm.feature_code
 AND c.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = wm.permission_code
 AND p.is_active = TRUE
ON CONFLICT (capability_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

-- 5) Software-level RBAC defaults
WITH role_permission_map(role_code, permission_code) AS (
  VALUES
    -- Company roles: full circular + notice access
    ('COMPANY_CEO', 'circular.view'),
    ('COMPANY_CEO', 'circular.create'),
    ('COMPANY_CEO', 'circular.publish'),
    ('COMPANY_CEO', 'circular.acknowledge'),
    ('COMPANY_CEO', 'circular.analytics'),
    ('COMPANY_CEO', 'circular.manage'),
    ('COMPANY_CEO', 'notice.view'),
    ('COMPANY_CEO', 'notice.create'),
    ('COMPANY_CEO', 'notice.publish'),
    ('COMPANY_CEO', 'notice.acknowledge'),
    ('COMPANY_CEO', 'notice.analytics'),
    ('COMPANY_CEO', 'notice.manage'),

    ('COMPANY_ASSOCIATE', 'circular.view'),
    ('COMPANY_ASSOCIATE', 'circular.create'),
    ('COMPANY_ASSOCIATE', 'circular.publish'),
    ('COMPANY_ASSOCIATE', 'circular.acknowledge'),
    ('COMPANY_ASSOCIATE', 'circular.analytics'),
    ('COMPANY_ASSOCIATE', 'circular.manage'),
    ('COMPANY_ASSOCIATE', 'notice.view'),
    ('COMPANY_ASSOCIATE', 'notice.create'),
    ('COMPANY_ASSOCIATE', 'notice.publish'),
    ('COMPANY_ASSOCIATE', 'notice.acknowledge'),
    ('COMPANY_ASSOCIATE', 'notice.analytics'),
    ('COMPANY_ASSOCIATE', 'notice.manage'),

    -- Institution leadership: full access
    ('CHAIRMAN_FOUNDER', 'circular.view'),
    ('CHAIRMAN_FOUNDER', 'circular.create'),
    ('CHAIRMAN_FOUNDER', 'circular.publish'),
    ('CHAIRMAN_FOUNDER', 'circular.acknowledge'),
    ('CHAIRMAN_FOUNDER', 'circular.analytics'),
    ('CHAIRMAN_FOUNDER', 'circular.manage'),
    ('CHAIRMAN_FOUNDER', 'notice.view'),
    ('CHAIRMAN_FOUNDER', 'notice.create'),
    ('CHAIRMAN_FOUNDER', 'notice.publish'),
    ('CHAIRMAN_FOUNDER', 'notice.acknowledge'),
    ('CHAIRMAN_FOUNDER', 'notice.analytics'),
    ('CHAIRMAN_FOUNDER', 'notice.manage'),

    ('SUPER_ADMIN', 'circular.view'),
    ('SUPER_ADMIN', 'circular.create'),
    ('SUPER_ADMIN', 'circular.publish'),
    ('SUPER_ADMIN', 'circular.acknowledge'),
    ('SUPER_ADMIN', 'circular.analytics'),
    ('SUPER_ADMIN', 'circular.manage'),
    ('SUPER_ADMIN', 'notice.view'),
    ('SUPER_ADMIN', 'notice.create'),
    ('SUPER_ADMIN', 'notice.publish'),
    ('SUPER_ADMIN', 'notice.acknowledge'),
    ('SUPER_ADMIN', 'notice.analytics'),
    ('SUPER_ADMIN', 'notice.manage'),

    ('CAMPUS_ADMIN', 'circular.view'),
    ('CAMPUS_ADMIN', 'circular.create'),
    ('CAMPUS_ADMIN', 'circular.publish'),
    ('CAMPUS_ADMIN', 'circular.acknowledge'),
    ('CAMPUS_ADMIN', 'circular.analytics'),
    ('CAMPUS_ADMIN', 'circular.manage'),
    ('CAMPUS_ADMIN', 'notice.view'),
    ('CAMPUS_ADMIN', 'notice.create'),
    ('CAMPUS_ADMIN', 'notice.publish'),
    ('CAMPUS_ADMIN', 'notice.acknowledge'),
    ('CAMPUS_ADMIN', 'notice.analytics'),
    ('CAMPUS_ADMIN', 'notice.manage'),

    -- Principal: operational full access
    ('PRINCIPAL', 'circular.view'),
    ('PRINCIPAL', 'circular.create'),
    ('PRINCIPAL', 'circular.publish'),
    ('PRINCIPAL', 'circular.acknowledge'),
    ('PRINCIPAL', 'circular.analytics'),
    ('PRINCIPAL', 'notice.view'),
    ('PRINCIPAL', 'notice.create'),
    ('PRINCIPAL', 'notice.publish'),
    ('PRINCIPAL', 'notice.acknowledge'),
    ('PRINCIPAL', 'notice.analytics'),

    -- Teachers: create + publish class-level, no analytics/manage by default
    ('TEACHER', 'circular.view'),
    ('TEACHER', 'circular.create'),
    ('TEACHER', 'circular.publish'),
    ('TEACHER', 'circular.acknowledge'),
    ('TEACHER', 'notice.view'),
    ('TEACHER', 'notice.create'),
    ('TEACHER', 'notice.publish'),
    ('TEACHER', 'notice.acknowledge'),

    -- End-users: read + acknowledgement
    ('PARENT', 'circular.view'),
    ('PARENT', 'circular.acknowledge'),
    ('PARENT', 'notice.view'),
    ('PARENT', 'notice.acknowledge'),

    ('STUDENT', 'circular.view'),
    ('STUDENT', 'circular.acknowledge'),
    ('STUDENT', 'notice.view'),
    ('STUDENT', 'notice.acknowledge')
)
INSERT INTO rbac_role_permissions
  (role_id, permission_id, is_active, created_at, updated_at)
SELECT r.id, p.id, TRUE, NOW(), NOW()
FROM role_permission_map rpm
JOIN roles r
  ON r.role_code = rpm.role_code
 AND r.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = rpm.permission_code
 AND p.is_active = TRUE
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

COMMIT;
