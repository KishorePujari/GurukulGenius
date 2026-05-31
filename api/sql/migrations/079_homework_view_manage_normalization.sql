-- 079_homework_view_manage_normalization.sql
-- Normalize Homework RBAC onto two primary permissions:
--   - homework.view
--   - homework.manage
-- Legacy granular permissions are left in place for compatibility, but
-- the application should depend on the normalized pair going forward.

BEGIN;

INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('homework.manage', 'Manage Homework', 'HOMEWORK', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_code = EXCLUDED.module_code,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

WITH manage_role_map(role_code) AS (
  VALUES
    ('COMPANY_CEO'),
    ('COMPANY_ASSOCIATE'),
    ('CHAIRMAN_FOUNDER'),
    ('SUPER_ADMIN'),
    ('CAMPUS_ADMIN'),
    ('PRINCIPAL'),
    ('TEACHER')
)
INSERT INTO rbac_role_permissions
  (role_id, permission_id, is_active, created_at, updated_at)
SELECT r.id, p.id, TRUE, NOW(), NOW()
FROM manage_role_map rpm
JOIN roles r
  ON r.role_code = rpm.role_code
 AND r.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = 'homework.manage'
 AND p.is_active = TRUE
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

WITH existing_manage_roles AS (
  SELECT DISTINCT rp.role_id
  FROM rbac_role_permissions rp
  JOIN rbac_permissions p
    ON p.id = rp.permission_id
   AND p.is_active = TRUE
  WHERE rp.is_active = TRUE
    AND p.permission_code IN ('homework.create', 'homework.evaluate', 'homework.analytics')
),
manage_permission AS (
  SELECT id AS permission_id
  FROM rbac_permissions
  WHERE permission_code = 'homework.manage'
    AND is_active = TRUE
)
INSERT INTO rbac_role_permissions
  (role_id, permission_id, is_active, created_at, updated_at)
SELECT emr.role_id, mp.permission_id, TRUE, NOW(), NOW()
FROM existing_manage_roles emr
CROSS JOIN manage_permission mp
WHERE NOT EXISTS (
  SELECT 1
  FROM rbac_role_permissions x
  WHERE x.role_id = emr.role_id
    AND x.permission_id = mp.permission_id
)
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

WITH homework_capability AS (
  SELECT id AS capability_id
  FROM product_capabilities
  WHERE feature_code = 'HOMEWORK'
    AND is_active = TRUE
),
wanted_map(permission_code) AS (
  VALUES
    ('homework.view'),
    ('homework.manage')
)
UPDATE capability_permission_map m
SET is_active = TRUE,
    updated_at = NOW()
FROM homework_capability hc
JOIN wanted_map wm ON TRUE
JOIN rbac_permissions p
  ON p.permission_code = wm.permission_code
 AND p.is_active = TRUE
WHERE m.capability_id = hc.capability_id
  AND m.permission_id = p.id;

WITH homework_capability AS (
  SELECT id AS capability_id
  FROM product_capabilities
  WHERE feature_code = 'HOMEWORK'
    AND is_active = TRUE
),
wanted_map(permission_code) AS (
  VALUES
    ('homework.view'),
    ('homework.manage')
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT hc.capability_id, p.id, TRUE, NOW(), NOW()
FROM homework_capability hc
JOIN wanted_map wm ON TRUE
JOIN rbac_permissions p
  ON p.permission_code = wm.permission_code
 AND p.is_active = TRUE
WHERE NOT EXISTS (
  SELECT 1
  FROM capability_permission_map m
  WHERE m.capability_id = hc.capability_id
    AND m.permission_id = p.id
);

COMMIT;
