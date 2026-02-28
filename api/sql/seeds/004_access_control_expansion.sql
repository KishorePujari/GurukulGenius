-- 004_access_control_expansion.sql
-- Permission catalog expansion for feature capability + RBAC + override screens.

INSERT INTO rbac_permissions (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('capability.software.manage', 'Manage Software Capabilities', 'ACCESS_CONTROL', TRUE, NOW(), NOW()),
  ('capability.institution.manage', 'Manage Institution Capabilities', 'ACCESS_CONTROL', TRUE, NOW(), NOW()),
  ('rbac.manage', 'Manage Role Access Matrix', 'ACCESS_CONTROL', TRUE, NOW(), NOW()),
  ('functionality.override', 'Manage User Access Overrides', 'ACCESS_CONTROL', TRUE, NOW(), NOW()),
  ('users.view', 'View Users', 'USERS', TRUE, NOW(), NOW()),
  ('users.manage', 'Manage Users', 'USERS', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

WITH role_permission_map(role_code, permission_code) AS (
  VALUES
    ('COMPANY_CEO', 'capability.software.manage'),
    ('COMPANY_CEO', 'capability.institution.manage'),
    ('COMPANY_CEO', 'rbac.manage'),
    ('COMPANY_CEO', 'functionality.override'),
    ('COMPANY_CEO', 'users.view'),
    ('COMPANY_CEO', 'users.manage'),

    ('COMPANY_ASSOCIATE', 'capability.software.manage'),
    ('COMPANY_ASSOCIATE', 'capability.institution.manage'),
    ('COMPANY_ASSOCIATE', 'rbac.manage'),
    ('COMPANY_ASSOCIATE', 'functionality.override'),
    ('COMPANY_ASSOCIATE', 'users.view'),
    ('COMPANY_ASSOCIATE', 'users.manage'),

    ('CHAIRMAN_FOUNDER', 'capability.institution.manage'),
    ('CHAIRMAN_FOUNDER', 'rbac.manage'),
    ('CHAIRMAN_FOUNDER', 'functionality.override'),
    ('CHAIRMAN_FOUNDER', 'users.view'),
    ('CHAIRMAN_FOUNDER', 'users.manage'),

    ('SUPER_ADMIN', 'capability.institution.manage'),
    ('SUPER_ADMIN', 'rbac.manage'),
    ('SUPER_ADMIN', 'functionality.override'),
    ('SUPER_ADMIN', 'users.view'),
    ('SUPER_ADMIN', 'users.manage'),

    ('CAMPUS_ADMIN', 'rbac.manage'),
    ('CAMPUS_ADMIN', 'functionality.override'),
    ('CAMPUS_ADMIN', 'users.view'),
    ('CAMPUS_ADMIN', 'users.manage'),

    ('PRINCIPAL', 'users.view')
)
INSERT INTO rbac_role_permissions (role_id, permission_id, is_active, created_at, updated_at)
SELECT r.id, p.id, TRUE, NOW(), NOW()
FROM role_permission_map rpm
JOIN roles r ON r.role_code = rpm.role_code
JOIN rbac_permissions p ON p.permission_code = rpm.permission_code
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();
