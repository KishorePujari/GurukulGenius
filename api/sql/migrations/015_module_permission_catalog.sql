-- 015_module_permission_catalog.sql
-- Adds module-level VIEW/MANAGE permissions and baseline role mappings
-- for MVP route-level enforcement.

INSERT INTO rbac_permissions (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('dashboard.manage', 'Manage Dashboard', 'DASHBOARD', TRUE, NOW(), NOW()),
  ('students.view', 'View Students', 'STUDENTS', TRUE, NOW(), NOW()),
  ('students.manage', 'Manage Students', 'STUDENTS', TRUE, NOW(), NOW()),
  ('attendance.view', 'View Attendance', 'ATTENDANCE', TRUE, NOW(), NOW()),
  ('attendance.manage', 'Manage Attendance', 'ATTENDANCE', TRUE, NOW(), NOW()),
  ('academics.view', 'View Academics', 'ACADEMICS', TRUE, NOW(), NOW()),
  ('academics.manage', 'Manage Academics', 'ACADEMICS', TRUE, NOW(), NOW()),
  ('fees.view', 'View Fees', 'FEES', TRUE, NOW(), NOW()),
  ('fees.manage', 'Manage Fees', 'FEES', TRUE, NOW(), NOW()),
  ('transport.view', 'View Transport', 'TRANSPORT', TRUE, NOW(), NOW()),
  ('transport.manage', 'Manage Transport', 'TRANSPORT', TRUE, NOW(), NOW()),
  ('payroll.view', 'View Payroll', 'PAYROLL', TRUE, NOW(), NOW()),
  ('payroll.manage', 'Manage Payroll', 'PAYROLL', TRUE, NOW(), NOW()),
  ('hr.view', 'View HR', 'HR', TRUE, NOW(), NOW()),
  ('hr.manage', 'Manage HR', 'HR', TRUE, NOW(), NOW()),
  ('notifications.view', 'View Notifications', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.manage', 'Manage Notifications', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('masters.view', 'View Masters', 'MASTERS', TRUE, NOW(), NOW()),
  ('masters.manage', 'Manage Masters', 'MASTERS', TRUE, NOW(), NOW()),
  ('support.view', 'View Support', 'SUPPORT', TRUE, NOW(), NOW()),
  ('support.manage', 'Manage Support', 'SUPPORT', TRUE, NOW(), NOW()),
  ('support.bot.use', 'Use Support Bot', 'SUPPORT', TRUE, NOW(), NOW()),
  ('sync_telemetry.view', 'View Sync Telemetry', 'SYNC', TRUE, NOW(), NOW()),
  ('sync_telemetry.manage', 'Manage Sync Telemetry', 'SYNC', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

WITH role_permission_map(role_code, permission_code) AS (
  VALUES
    -- Company roles: full access
    ('COMPANY_CEO', 'dashboard.view'),
    ('COMPANY_CEO', 'dashboard.manage'),
    ('COMPANY_CEO', 'students.view'),
    ('COMPANY_CEO', 'students.manage'),
    ('COMPANY_CEO', 'attendance.view'),
    ('COMPANY_CEO', 'attendance.manage'),
    ('COMPANY_CEO', 'academics.view'),
    ('COMPANY_CEO', 'academics.manage'),
    ('COMPANY_CEO', 'fees.view'),
    ('COMPANY_CEO', 'fees.manage'),
    ('COMPANY_CEO', 'transport.view'),
    ('COMPANY_CEO', 'transport.manage'),
    ('COMPANY_CEO', 'payroll.view'),
    ('COMPANY_CEO', 'payroll.manage'),
    ('COMPANY_CEO', 'hr.view'),
    ('COMPANY_CEO', 'hr.manage'),
    ('COMPANY_CEO', 'notifications.view'),
    ('COMPANY_CEO', 'notifications.manage'),
    ('COMPANY_CEO', 'masters.view'),
    ('COMPANY_CEO', 'masters.manage'),
    ('COMPANY_CEO', 'support.view'),
    ('COMPANY_CEO', 'support.manage'),
    ('COMPANY_CEO', 'support.bot.use'),
    ('COMPANY_CEO', 'sync_telemetry.view'),
    ('COMPANY_CEO', 'sync_telemetry.manage'),

    ('COMPANY_ASSOCIATE', 'dashboard.view'),
    ('COMPANY_ASSOCIATE', 'dashboard.manage'),
    ('COMPANY_ASSOCIATE', 'students.view'),
    ('COMPANY_ASSOCIATE', 'students.manage'),
    ('COMPANY_ASSOCIATE', 'attendance.view'),
    ('COMPANY_ASSOCIATE', 'attendance.manage'),
    ('COMPANY_ASSOCIATE', 'academics.view'),
    ('COMPANY_ASSOCIATE', 'academics.manage'),
    ('COMPANY_ASSOCIATE', 'fees.view'),
    ('COMPANY_ASSOCIATE', 'fees.manage'),
    ('COMPANY_ASSOCIATE', 'transport.view'),
    ('COMPANY_ASSOCIATE', 'transport.manage'),
    ('COMPANY_ASSOCIATE', 'payroll.view'),
    ('COMPANY_ASSOCIATE', 'payroll.manage'),
    ('COMPANY_ASSOCIATE', 'hr.view'),
    ('COMPANY_ASSOCIATE', 'hr.manage'),
    ('COMPANY_ASSOCIATE', 'notifications.view'),
    ('COMPANY_ASSOCIATE', 'notifications.manage'),
    ('COMPANY_ASSOCIATE', 'masters.view'),
    ('COMPANY_ASSOCIATE', 'masters.manage'),
    ('COMPANY_ASSOCIATE', 'support.view'),
    ('COMPANY_ASSOCIATE', 'support.manage'),
    ('COMPANY_ASSOCIATE', 'support.bot.use'),
    ('COMPANY_ASSOCIATE', 'sync_telemetry.view'),
    ('COMPANY_ASSOCIATE', 'sync_telemetry.manage'),

    -- Institution high-level roles
    ('CHAIRMAN_FOUNDER', 'dashboard.view'),
    ('CHAIRMAN_FOUNDER', 'students.manage'),
    ('CHAIRMAN_FOUNDER', 'attendance.manage'),
    ('CHAIRMAN_FOUNDER', 'academics.manage'),
    ('CHAIRMAN_FOUNDER', 'fees.manage'),
    ('CHAIRMAN_FOUNDER', 'transport.manage'),
    ('CHAIRMAN_FOUNDER', 'payroll.manage'),
    ('CHAIRMAN_FOUNDER', 'hr.manage'),
    ('CHAIRMAN_FOUNDER', 'notifications.manage'),
    ('CHAIRMAN_FOUNDER', 'masters.manage'),
    ('CHAIRMAN_FOUNDER', 'support.view'),
    ('CHAIRMAN_FOUNDER', 'support.bot.use'),

    ('SUPER_ADMIN', 'dashboard.view'),
    ('SUPER_ADMIN', 'students.manage'),
    ('SUPER_ADMIN', 'attendance.manage'),
    ('SUPER_ADMIN', 'academics.manage'),
    ('SUPER_ADMIN', 'fees.manage'),
    ('SUPER_ADMIN', 'transport.manage'),
    ('SUPER_ADMIN', 'payroll.manage'),
    ('SUPER_ADMIN', 'hr.manage'),
    ('SUPER_ADMIN', 'notifications.manage'),
    ('SUPER_ADMIN', 'masters.manage'),
    ('SUPER_ADMIN', 'support.view'),
    ('SUPER_ADMIN', 'support.bot.use'),

    ('CAMPUS_ADMIN', 'dashboard.view'),
    ('CAMPUS_ADMIN', 'students.manage'),
    ('CAMPUS_ADMIN', 'attendance.manage'),
    ('CAMPUS_ADMIN', 'academics.manage'),
    ('CAMPUS_ADMIN', 'fees.manage'),
    ('CAMPUS_ADMIN', 'transport.manage'),
    ('CAMPUS_ADMIN', 'payroll.manage'),
    ('CAMPUS_ADMIN', 'hr.manage'),
    ('CAMPUS_ADMIN', 'notifications.manage'),
    ('CAMPUS_ADMIN', 'masters.manage'),
    ('CAMPUS_ADMIN', 'support.view'),
    ('CAMPUS_ADMIN', 'support.bot.use'),

    -- Campus/functional roles
    ('PRINCIPAL', 'dashboard.view'),
    ('PRINCIPAL', 'students.view'),
    ('PRINCIPAL', 'attendance.manage'),
    ('PRINCIPAL', 'academics.manage'),
    ('PRINCIPAL', 'fees.view'),
    ('PRINCIPAL', 'transport.view'),
    ('PRINCIPAL', 'payroll.view'),
    ('PRINCIPAL', 'notifications.view'),
    ('PRINCIPAL', 'support.view'),
    ('PRINCIPAL', 'support.bot.use'),

    ('TEACHER', 'dashboard.view'),
    ('TEACHER', 'students.view'),
    ('TEACHER', 'attendance.manage'),
    ('TEACHER', 'academics.view'),
    ('TEACHER', 'support.bot.use'),

    ('FEE_COLLECTOR', 'dashboard.view'),
    ('FEE_COLLECTOR', 'students.view'),
    ('FEE_COLLECTOR', 'fees.manage'),
    ('FEE_COLLECTOR', 'support.bot.use'),

    ('HR_ADMIN', 'dashboard.view'),
    ('HR_ADMIN', 'students.view'),
    ('HR_ADMIN', 'hr.manage'),
    ('HR_ADMIN', 'payroll.manage'),
    ('HR_ADMIN', 'support.view'),

    ('LIBRARIAN', 'dashboard.view'),
    ('LIBRARIAN', 'students.view'),
    ('LIBRARIAN', 'support.view'),

    ('FRONT_DESK', 'dashboard.view'),
    ('FRONT_DESK', 'students.view'),
    ('FRONT_DESK', 'attendance.view'),
    ('FRONT_DESK', 'fees.view'),
    ('FRONT_DESK', 'transport.view'),
    ('FRONT_DESK', 'support.view'),

    ('HOSTEL_WARDEN', 'dashboard.view'),
    ('HOSTEL_WARDEN', 'transport.view'),
    ('HOSTEL_WARDEN', 'support.bot.use'),

    ('SECURITY', 'dashboard.view'),
    ('SECURITY', 'transport.view'),
    ('SECURITY', 'support.bot.use'),

    ('DRIVER', 'dashboard.view'),
    ('DRIVER', 'transport.view'),
    ('DRIVER', 'support.bot.use'),

    ('ATTENDANT', 'dashboard.view'),
    ('ATTENDANT', 'transport.view'),
    ('ATTENDANT', 'support.bot.use'),

    -- End user roles
    ('PARENT', 'dashboard.view'),
    ('PARENT', 'fees.view'),
    ('PARENT', 'attendance.view'),
    ('PARENT', 'support.bot.use'),

    ('STUDENT', 'dashboard.view'),
    ('STUDENT', 'fees.view'),
    ('STUDENT', 'attendance.view'),
    ('STUDENT', 'support.bot.use'),

    ('USER', 'dashboard.view'),
    ('USER', 'support.bot.use')
)
INSERT INTO rbac_role_permissions (role_id, permission_id, is_active, created_at, updated_at)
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

