-- 034_seed_education_departments.sql
-- Seeds common school/college departments into product_departments.
-- Safe to rerun: updates by code, inserts only when both code and name are new.

WITH seed(department_code, department_name, sort_order) AS (
  VALUES
    ('ACADEMICS', 'Academics', 10),
    ('ADMISSIONS', 'Admissions', 20),
    ('ADMINISTRATION', 'Administration', 30),
    ('EXAMINATION', 'Examination Cell', 40),
    ('STUDENT_AFFAIRS', 'Student Affairs', 50),
    ('REGISTRAR', 'Registrar Office', 60),
    ('FINANCE_ACCOUNTS', 'Finance & Accounts', 70),
    ('HR', 'Human Resources', 80),
    ('IT_SYSTEMS', 'IT & Systems', 90),
    ('LIBRARY', 'Library', 100),
    ('LABORATORIES', 'Laboratories', 110),
    ('SPORTS_PE', 'Sports & Physical Education', 120),
    ('ARTS_CULTURE', 'Arts & Culture', 130),
    ('TRANSPORT', 'Transport', 140),
    ('HOSTEL', 'Hostel', 150),
    ('SECURITY', 'Security', 160),
    ('MAINTENANCE', 'Maintenance', 170),
    ('FACILITIES', 'Facilities Management', 180),
    ('PROCUREMENT', 'Procurement & Stores', 190),
    ('MEDICAL_WELLNESS', 'Medical & Wellness', 200),
    ('COUNSELING', 'Counseling & Guidance', 210),
    ('SPECIAL_ED', 'Special Education', 220),
    ('RESEARCH_INNOVATION', 'Research & Innovation', 230),
    ('PLACEMENTS', 'Placements & Career Services', 240),
    ('ALUMNI_RELATIONS', 'Alumni Relations', 250),
    ('IQAC_QA', 'Quality Assurance (IQAC)', 260),
    ('LEGAL_COMPLIANCE', 'Legal & Compliance', 270),
    ('COMMUNICATIONS_PR', 'Communications & PR', 280),
    ('MARKETING_OUTREACH', 'Marketing & Outreach', 290),
    ('PARENT_RELATIONS', 'Parent Relations', 300)
),
updated AS (
  UPDATE product_departments pd
  SET department_name = s.department_name,
      sort_order = s.sort_order,
      is_active = TRUE,
      updated_at = NOW()
  FROM seed s
  WHERE pd.department_code = s.department_code
  RETURNING pd.department_code
)
INSERT INTO product_departments
  (department_code, department_name, sort_order, is_active, created_at, updated_at)
SELECT
  s.department_code,
  s.department_name,
  s.sort_order,
  TRUE,
  NOW(),
  NOW()
FROM seed s
WHERE NOT EXISTS (
  SELECT 1 FROM product_departments pd
  WHERE pd.department_code = s.department_code
     OR LOWER(pd.department_name) = LOWER(s.department_name)
);
