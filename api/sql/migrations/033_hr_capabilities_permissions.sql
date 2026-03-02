-- 033_hr_capabilities_permissions.sql
-- Adds explicit software capabilities and permission mappings
-- for newly implemented HR functionalities.

-- 1) Product capabilities for HR pages/features.
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('STAFF_MANAGEMENT', 'Staff Management', 'HR', 'Manage institution staff directory, profile, status and compensation setup', TRUE, '{}'::jsonb, 110, TRUE, NOW(), NOW()),
  ('HR_SETTINGS', 'HR Settings', 'HR', 'Configure institution HR validation rules such as PAN/Aadhaar/email and mandatory fields', TRUE, '{}'::jsonb, 120, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 2) Product-level feature flags for above capabilities.
INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
VALUES
  ('STAFF_MANAGEMENT', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('HR_SETTINGS', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW())
ON CONFLICT (feature_code) WHERE scope_type = 'PRODUCT' AND scope_ref_id IS NULL DO UPDATE
  SET is_enabled = EXCLUDED.is_enabled,
      config_json = EXCLUDED.config_json,
      updated_at = NOW();

-- 3) Explicit capability -> permission mapping.
WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('STAFF_MANAGEMENT', 'hr.view'),
    ('STAFF_MANAGEMENT', 'hr.manage'),
    ('HR_SETTINGS', 'hr.view'),
    ('HR_SETTINGS', 'hr.manage')
),
resolved AS (
  SELECT
    pc.id AS capability_id,
    rp.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities pc
    ON pc.feature_code = wm.feature_code
  JOIN rbac_permissions rp
    ON rp.permission_code = wm.permission_code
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
ON CONFLICT (capability_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();
