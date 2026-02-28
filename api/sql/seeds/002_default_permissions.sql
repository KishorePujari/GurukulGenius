-- 002_default_permissions.sql
-- Baseline permission catalog and role-permission mappings.

INSERT INTO rbac_permissions (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('institution.read', 'View Institutions', 'INSTITUTION', TRUE, NOW(), NOW()),
  ('institution.manage', 'Manage Institutions', 'INSTITUTION', TRUE, NOW(), NOW()),
  ('campus.read', 'View Campuses', 'INSTITUTION', TRUE, NOW(), NOW()),
  ('campus.manage', 'Manage Campuses', 'INSTITUTION', TRUE, NOW(), NOW()),
  ('access_control.manage', 'Manage Access Control', 'ACCESS_CONTROL', TRUE, NOW(), NOW()),
  ('feature_flags.manage', 'Manage Feature Flags', 'ACCESS_CONTROL', TRUE, NOW(), NOW()),
  ('notifications.policy.software.manage', 'Manage Software Notification Policies', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.policy.institution.manage', 'Manage Institution Notification Policies', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.user.manage', 'Manage User Notification Preferences', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('dashboard.view', 'View Dashboard', 'DASHBOARD', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

WITH role_permission_map(role_code, permission_code) AS (
  VALUES
    -- Company-level super access
    ('COMPANY_CEO', 'institution.read'),
    ('COMPANY_CEO', 'institution.manage'),
    ('COMPANY_CEO', 'campus.read'),
    ('COMPANY_CEO', 'campus.manage'),
    ('COMPANY_CEO', 'access_control.manage'),
    ('COMPANY_CEO', 'feature_flags.manage'),
    ('COMPANY_CEO', 'notifications.policy.software.manage'),
    ('COMPANY_CEO', 'notifications.policy.institution.manage'),
    ('COMPANY_CEO', 'notifications.user.manage'),
    ('COMPANY_CEO', 'dashboard.view'),

    ('COMPANY_ASSOCIATE', 'institution.read'),
    ('COMPANY_ASSOCIATE', 'institution.manage'),
    ('COMPANY_ASSOCIATE', 'campus.read'),
    ('COMPANY_ASSOCIATE', 'campus.manage'),
    ('COMPANY_ASSOCIATE', 'access_control.manage'),
    ('COMPANY_ASSOCIATE', 'feature_flags.manage'),
    ('COMPANY_ASSOCIATE', 'notifications.policy.software.manage'),
    ('COMPANY_ASSOCIATE', 'notifications.policy.institution.manage'),
    ('COMPANY_ASSOCIATE', 'notifications.user.manage'),
    ('COMPANY_ASSOCIATE', 'dashboard.view'),

    -- Institution high-level roles
    ('CHAIRMAN_FOUNDER', 'institution.read'),
    ('CHAIRMAN_FOUNDER', 'institution.manage'),
    ('CHAIRMAN_FOUNDER', 'campus.read'),
    ('CHAIRMAN_FOUNDER', 'campus.manage'),
    ('CHAIRMAN_FOUNDER', 'notifications.policy.institution.manage'),
    ('CHAIRMAN_FOUNDER', 'notifications.user.manage'),
    ('CHAIRMAN_FOUNDER', 'dashboard.view'),

    ('SUPER_ADMIN', 'institution.read'),
    ('SUPER_ADMIN', 'institution.manage'),
    ('SUPER_ADMIN', 'campus.read'),
    ('SUPER_ADMIN', 'campus.manage'),
    ('SUPER_ADMIN', 'notifications.policy.institution.manage'),
    ('SUPER_ADMIN', 'notifications.user.manage'),
    ('SUPER_ADMIN', 'dashboard.view'),

    ('CAMPUS_ADMIN', 'institution.read'),
    ('CAMPUS_ADMIN', 'institution.manage'),
    ('CAMPUS_ADMIN', 'campus.read'),
    ('CAMPUS_ADMIN', 'campus.manage'),
    ('CAMPUS_ADMIN', 'notifications.policy.institution.manage'),
    ('CAMPUS_ADMIN', 'notifications.user.manage'),
    ('CAMPUS_ADMIN', 'dashboard.view'),

    -- Campus/functional roles
    ('PRINCIPAL', 'institution.read'),
    ('PRINCIPAL', 'campus.read'),
    ('PRINCIPAL', 'campus.manage'),
    ('PRINCIPAL', 'notifications.user.manage'),
    ('PRINCIPAL', 'dashboard.view'),

    ('HR_ADMIN', 'institution.read'),
    ('HR_ADMIN', 'campus.read'),
    ('HR_ADMIN', 'dashboard.view'),

    ('FEE_COLLECTOR', 'campus.read'),
    ('FEE_COLLECTOR', 'dashboard.view'),

    ('TEACHER', 'campus.read'),
    ('TEACHER', 'dashboard.view'),

    ('LIBRARIAN', 'campus.read'),
    ('LIBRARIAN', 'dashboard.view'),

    ('FRONT_DESK', 'campus.read'),
    ('FRONT_DESK', 'dashboard.view'),

    ('HOSTEL_WARDEN', 'campus.read'),
    ('HOSTEL_WARDEN', 'dashboard.view'),

    ('SECURITY', 'campus.read'),
    ('SECURITY', 'dashboard.view'),

    ('DRIVER', 'campus.read'),
    ('DRIVER', 'dashboard.view'),

    ('ATTENDANT', 'campus.read'),
    ('ATTENDANT', 'dashboard.view'),

    -- End-user roles
    ('PARENT', 'dashboard.view'),
    ('STUDENT', 'dashboard.view'),
    ('USER', 'dashboard.view')
)
INSERT INTO rbac_role_permissions (role_id, permission_id, is_active, created_at, updated_at)
SELECT r.id, p.id, TRUE, NOW(), NOW()
FROM role_permission_map rpm
JOIN roles r ON r.role_code = rpm.role_code
JOIN rbac_permissions p ON p.permission_code = rpm.permission_code
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();
