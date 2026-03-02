-- 035_seed_education_designations.sql
-- Seeds common school/college designations into product_designations.
-- Safe to rerun: updates by code, inserts only when both code and name are new.

WITH seed(designation_code, designation_name, sort_order) AS (
  VALUES
    ('CHAIRMAN_FOUNDER', 'Chairman / Founder', 10),
    ('GOVERNING_MEMBER', 'Governing Body Member', 20),
    ('DIRECTOR', 'Director', 30),
    ('PRINCIPAL', 'Principal', 40),
    ('VICE_PRINCIPAL', 'Vice Principal', 50),
    ('DEAN', 'Dean', 60),
    ('ACADEMIC_COORDINATOR', 'Academic Coordinator', 70),
    ('HOD', 'Head of Department', 80),
    ('SENIOR_TEACHER', 'Senior Teacher', 90),
    ('ASSISTANT_TEACHER', 'Assistant Teacher', 100),
    ('LAB_INCHARGE', 'Lab Incharge', 110),
    ('LIBRARIAN', 'Librarian', 120),
    ('COUNSELOR', 'Counselor', 130),
    ('SPECIAL_EDUCATOR', 'Special Educator', 140),
    ('EXAM_OFFICER', 'Exam Officer', 150),
    ('ADMISSIONS_OFFICER', 'Admissions Officer', 160),
    ('FRONT_DESK_EXECUTIVE', 'Front Desk Executive', 170),
    ('IT_ADMIN', 'IT Administrator', 180),
    ('HR_MANAGER', 'HR Manager', 190),
    ('ACCOUNTS_MANAGER', 'Accounts Manager', 200),
    ('FEE_COLLECTOR', 'Fee Collector', 210),
    ('PAYROLL_EXECUTIVE', 'Payroll Executive', 220),
    ('TRANSPORT_MANAGER', 'Transport Manager', 230),
    ('DRIVER', 'Driver', 240),
    ('SECURITY_OFFICER', 'Security Officer', 250),
    ('HOSTEL_WARDEN', 'Hostel Warden', 260),
    ('ATTENDANT', 'Attendant', 270),
    ('NURSE', 'Nurse', 280),
    ('MAINTENANCE_SUPERVISOR', 'Maintenance Supervisor', 290),
    ('OFFICE_ASSISTANT', 'Office Assistant', 300)
),
updated AS (
  UPDATE product_designations pd
  SET designation_name = s.designation_name,
      sort_order = s.sort_order,
      is_active = TRUE,
      updated_at = NOW()
  FROM seed s
  WHERE pd.designation_code = s.designation_code
  RETURNING pd.designation_code
)
INSERT INTO product_designations
  (designation_code, designation_name, sort_order, is_active, created_at, updated_at)
SELECT
  s.designation_code,
  s.designation_name,
  s.sort_order,
  TRUE,
  NOW(),
  NOW()
FROM seed s
WHERE NOT EXISTS (
  SELECT 1 FROM product_designations pd
  WHERE pd.designation_code = s.designation_code
     OR LOWER(pd.designation_name) = LOWER(s.designation_name)
);
