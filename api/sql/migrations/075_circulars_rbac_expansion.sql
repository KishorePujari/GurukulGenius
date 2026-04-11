-- 075_circulars_rbac_expansion.sql
-- Compatibility-safe RBAC expansion for circular flows.
-- Uses this repo schema (product_capabilities/rbac_permissions/rbac_role_permissions).

BEGIN;

-- 1) Add any missing granular permissions (idempotent).
INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('circular.response', 'Submit Circular Responses', 'COMMUNICATION', TRUE, NOW(), NOW()),
  ('circular.remind', 'Send Circular Reminders', 'COMMUNICATION', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- 2) Map to capability (CIRCULARS) when capability exists.
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id, p.id, TRUE, NOW(), NOW()
FROM product_capabilities c
JOIN rbac_permissions p
  ON p.permission_code IN ('circular.response', 'circular.remind')
WHERE c.feature_code = 'CIRCULARS'
  AND c.is_active = TRUE
ON CONFLICT (capability_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

-- 3) Software baseline defaults by role (idempotent).
WITH role_permission_map(role_code, permission_code) AS (
  VALUES
    ('COMPANY_CEO', 'circular.response'),
    ('COMPANY_CEO', 'circular.remind'),
    ('COMPANY_ASSOCIATE', 'circular.response'),
    ('COMPANY_ASSOCIATE', 'circular.remind'),
    ('CHAIRMAN_FOUNDER', 'circular.response'),
    ('CHAIRMAN_FOUNDER', 'circular.remind'),
    ('SUPER_ADMIN', 'circular.response'),
    ('SUPER_ADMIN', 'circular.remind'),
    ('CAMPUS_ADMIN', 'circular.response'),
    ('CAMPUS_ADMIN', 'circular.remind'),
    ('PRINCIPAL', 'circular.response'),
    ('PRINCIPAL', 'circular.remind'),
    ('TEACHER', 'circular.response'),
    ('TEACHER', 'circular.remind'),
    ('PARENT', 'circular.response'),
    ('STUDENT', 'circular.response')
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
