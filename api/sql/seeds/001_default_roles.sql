-- 001_default_roles.sql
-- Baseline role catalog for Gurukul Genius.

INSERT INTO roles (role_code, role_name, role_scope, is_system, is_active, created_at, updated_at)
VALUES
  ('COMPANY_CEO', 'Company CEO', 'COMPANY', TRUE, TRUE, NOW(), NOW()),
  ('COMPANY_ASSOCIATE', 'Company Associate', 'COMPANY', TRUE, TRUE, NOW(), NOW()),
  ('CHAIRMAN_FOUNDER', 'Chairman Founder', 'INSTITUTION', TRUE, TRUE, NOW(), NOW()),
  ('SUPER_ADMIN', 'Super Admin', 'INSTITUTION', TRUE, TRUE, NOW(), NOW()),
  ('CAMPUS_ADMIN', 'Campus Admin', 'INSTITUTION', TRUE, TRUE, NOW(), NOW()),
  ('PRINCIPAL', 'Principal', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('HR_ADMIN', 'HR Admin', 'INSTITUTION', TRUE, TRUE, NOW(), NOW()),
  ('FEE_COLLECTOR', 'Fee Collector', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('TEACHER', 'Teacher', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('LIBRARIAN', 'Librarian', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('FRONT_DESK', 'Front Desk', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('HOSTEL_WARDEN', 'Hostel Warden', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('SECURITY', 'Security', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('DRIVER', 'Driver', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('ATTENDANT', 'Attendant', 'CAMPUS', TRUE, TRUE, NOW(), NOW()),
  ('PARENT', 'Parent', 'USER', TRUE, TRUE, NOW(), NOW()),
  ('STUDENT', 'Student', 'USER', TRUE, TRUE, NOW(), NOW()),
  ('USER', 'User', 'USER', TRUE, TRUE, NOW(), NOW())
ON CONFLICT (role_code) DO UPDATE
  SET role_name = EXCLUDED.role_name,
      role_scope = EXCLUDED.role_scope,
      is_system = EXCLUDED.is_system,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();
