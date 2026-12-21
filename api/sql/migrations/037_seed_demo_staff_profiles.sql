-- 037_seed_demo_staff_profiles.sql
-- Seeds comprehensive demo staff:
-- 1) Teaching staff for all active institution subjects.
-- 2) Non-teaching + leadership staff across common school operations.
-- Safe to rerun via ON CONFLICT (institution_id, staff_code).

-- Teaching staff for each active subject in each institution.
WITH subject_teachers AS (
  SELECT
    s.institution_id,
    c.id AS campus_id,
    s.subject_name,
    ROW_NUMBER() OVER (PARTITION BY s.institution_id ORDER BY s.sort_order, LOWER(s.subject_name), s.id) AS rn
  FROM institution_subjects s
  LEFT JOIN LATERAL (
    SELECT c1.id
    FROM campuses c1
    WHERE c1.institution_id = s.institution_id
      AND c1.is_active = TRUE
    ORDER BY c1.created_at ASC
    LIMIT 1
  ) c ON TRUE
  WHERE s.is_active = TRUE
),
teacher_payload AS (
  SELECT
    st.institution_id,
    st.campus_id,
    ('TCH' || LPAD(st.rn::text, 4, '0')) AS staff_code,
    (7000000000::bigint + st.rn::bigint + (ABS(('x' || SUBSTRING(REPLACE(st.institution_id::text, '-', ''), 1, 8))::bit(32)::int) % 10000))::text AS mobile_number,
    'Teacher' AS first_name,
    NULL::text AS middle_name,
    st.subject_name AS last_name,
    ('Teacher ' || st.subject_name) AS full_name,
    'TEACHING'::text AS staff_type,
    'FULL_TIME'::text AS employment_type,
    pd.id AS department_id,
    pdes.id AS designation_id,
    'TEACHER'::text AS role_code,
    (CURRENT_DATE - ((st.rn % 1400) + 120)::int) AS joining_date,
    ROUND((((st.rn % 120) + 6)::numeric / 10), 2) AS experience_years,
    ('teacher.' || LOWER(REGEXP_REPLACE(st.subject_name, '[^a-zA-Z0-9]+', '.', 'g')) || '+' || st.rn::text || '@gurukul.demo') AS email,
    'India'::text AS country,
    TRUE AS is_active
  FROM subject_teachers st
  -- These are fallback choices, not separate staff rows for each match.
  LEFT JOIN (
    SELECT id FROM product_departments
    WHERE is_active AND LOWER(department_name) IN ('academics', 'academic')
    ORDER BY (LOWER(department_name) = 'academics') DESC, id
    LIMIT 1
  ) pd ON TRUE
  LEFT JOIN (
    SELECT id FROM product_designations
    WHERE is_active AND designation_code IN ('SENIOR_TEACHER', 'ASSISTANT_TEACHER')
    ORDER BY (designation_code = 'SENIOR_TEACHER') DESC, id
    LIMIT 1
  ) pdes ON TRUE
),
teacher_insert AS (
  INSERT INTO hr_staff_profiles (
    institution_id, campus_id, staff_code, mobile_number, first_name, middle_name, last_name, full_name,
    staff_type, employment_type, department_id, designation_id, role_code, joining_date, experience_years,
    email, country, is_active, created_at, updated_at
  )
  SELECT
    tp.institution_id,
    tp.campus_id,
    tp.staff_code,
    RIGHT(tp.mobile_number, 10),
    tp.first_name,
    tp.middle_name,
    tp.last_name,
    tp.full_name,
    tp.staff_type,
    tp.employment_type,
    tp.department_id,
    tp.designation_id,
    tp.role_code,
    tp.joining_date,
    tp.experience_years,
    tp.email,
    tp.country,
    tp.is_active,
    NOW(),
    NOW()
  FROM teacher_payload tp
  JOIN roles r
    ON r.role_code = tp.role_code
   AND r.is_active = TRUE
  ON CONFLICT (institution_id, staff_code) DO UPDATE
    SET campus_id = EXCLUDED.campus_id,
        mobile_number = EXCLUDED.mobile_number,
        first_name = EXCLUDED.first_name,
        middle_name = EXCLUDED.middle_name,
        last_name = EXCLUDED.last_name,
        full_name = EXCLUDED.full_name,
        staff_type = EXCLUDED.staff_type,
        employment_type = EXCLUDED.employment_type,
        department_id = EXCLUDED.department_id,
        designation_id = EXCLUDED.designation_id,
        role_code = EXCLUDED.role_code,
        joining_date = EXCLUDED.joining_date,
        experience_years = EXCLUDED.experience_years,
        email = EXCLUDED.email,
        country = EXCLUDED.country,
        is_active = TRUE,
        updated_at = NOW()
  RETURNING 1
),
base_institutions AS (
  SELECT i.id AS institution_id, c.id AS campus_id
  FROM institutions i
  LEFT JOIN LATERAL (
    SELECT c1.id
    FROM campuses c1
    WHERE c1.institution_id = i.id
      AND c1.is_active = TRUE
    ORDER BY c1.created_at ASC
    LIMIT 1
  ) c ON TRUE
  WHERE i.is_active = TRUE
),
non_teaching_seed(role_code, first_name, last_name, department_name, designation_code, employment_type, staff_type, salary_basic, salary_hra, salary_da, salary_ta, salary_other_allowance) AS (
  VALUES
    ('PRINCIPAL',        'Aarav',  'Principal',   'Academics',             'PRINCIPAL',            'FULL_TIME', 'NON_TEACHING', 95000, 22000, 12000, 5000, 2500),
    ('SUPER_ADMIN',      'Nikhil', 'Superadmin',  'Administration',        'VICE_PRINCIPAL',       'FULL_TIME', 'NON_TEACHING', 82000, 19000, 10500, 4300, 2100),
    ('HR_ADMIN',         'Isha',   'HR',          'Human Resources',       'HR_MANAGER',           'FULL_TIME', 'NON_TEACHING', 52000, 12000, 7000, 3000, 1500),
    ('FRONT_DESK',       'Neha',   'Frontdesk',   'Administration',        'FRONT_DESK_EXECUTIVE', 'FULL_TIME', 'NON_TEACHING', 28000, 7000, 4000, 2000, 1000),
    ('FEE_COLLECTOR',    'Rohan',  'Fees',        'Finance & Accounts',    'FEE_COLLECTOR',        'FULL_TIME', 'NON_TEACHING', 32000, 8000, 4500, 2200, 1200),
    ('LIBRARIAN',        'Maya',   'Library',     'Library',               'LIBRARIAN',            'FULL_TIME', 'NON_TEACHING', 36000, 9000, 5000, 2500, 1000),
    ('DRIVER',           'Vikram', 'Driver',      'Transport',             'DRIVER',               'FULL_TIME', 'NON_TEACHING', 24000, 6000, 3200, 1800, 800),
    ('SECURITY',         'Ravi',   'Security',    'Security',              'SECURITY_OFFICER',     'FULL_TIME', 'NON_TEACHING', 22000, 5500, 3000, 1500, 700),
    ('HOSTEL_WARDEN',    'Pooja',  'Warden',      'Hostel',                'HOSTEL_WARDEN',        'FULL_TIME', 'NON_TEACHING', 34000, 8500, 4800, 2100, 1200),
    ('ATTENDANT',        'Suresh', 'Attendant',   'Maintenance',           'ATTENDANT',            'FULL_TIME', 'NON_TEACHING', 18000, 4200, 2500, 1200, 500),
    ('CAMPUS_ADMIN',     'Kiran',  'Campusadmin', 'Administration',        'ACADEMIC_COORDINATOR', 'FULL_TIME', 'NON_TEACHING', 64000, 15000, 8500, 3500, 1800)
),
non_teaching_payload AS (
  SELECT
    bi.institution_id,
    bi.campus_id,
    nts.role_code,
    nts.first_name,
    nts.last_name,
    nts.department_name,
    nts.designation_code,
    nts.employment_type,
    nts.staff_type,
    nts.salary_basic,
    nts.salary_hra,
    nts.salary_da,
    nts.salary_ta,
    nts.salary_other_allowance,
    ROW_NUMBER() OVER (PARTITION BY bi.institution_id ORDER BY nts.role_code) AS rn
  FROM base_institutions bi
  CROSS JOIN non_teaching_seed nts
),
non_teaching_insert AS (
  INSERT INTO hr_staff_profiles (
    institution_id, campus_id, staff_code, mobile_number, first_name, middle_name, last_name, full_name,
    staff_type, employment_type, department_id, designation_id, role_code, joining_date, experience_years,
    email, country, is_active, salary_basic, salary_hra, salary_da, salary_ta, salary_other_allowance,
    created_at, updated_at
  )
  SELECT
    np.institution_id,
    np.campus_id,
    ('NST' || LPAD(np.rn::text, 4, '0')),
    RIGHT((7600000000::bigint + np.rn::bigint + (ABS(('x' || SUBSTRING(REPLACE(np.institution_id::text, '-', ''), 1, 8))::bit(32)::int) % 10000))::text, 10),
    np.first_name,
    NULL::text,
    np.last_name,
    (np.first_name || ' ' || np.last_name),
    np.staff_type,
    np.employment_type,
    pd.id,
    pdes.id,
    np.role_code,
    (CURRENT_DATE - ((np.rn % 1800) + 180)::int),
    ROUND((((np.rn % 140) + 8)::numeric / 10), 2),
    (LOWER(np.first_name) || '.' || LOWER(np.last_name) || '+' || np.rn::text || '@gurukul.demo'),
    'India',
    TRUE,
    np.salary_basic,
    np.salary_hra,
    np.salary_da,
    np.salary_ta,
    np.salary_other_allowance,
    NOW(),
    NOW()
  FROM non_teaching_payload np
  JOIN roles r
    ON r.role_code = np.role_code
   AND r.is_active = TRUE
  LEFT JOIN product_departments pd
    ON pd.is_active = TRUE
   AND LOWER(pd.department_name) = LOWER(np.department_name)
  LEFT JOIN product_designations pdes
    ON pdes.is_active = TRUE
   AND pdes.designation_code = np.designation_code
  ON CONFLICT (institution_id, staff_code) DO UPDATE
    SET campus_id = EXCLUDED.campus_id,
        mobile_number = EXCLUDED.mobile_number,
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        full_name = EXCLUDED.full_name,
        staff_type = EXCLUDED.staff_type,
        employment_type = EXCLUDED.employment_type,
        department_id = EXCLUDED.department_id,
        designation_id = EXCLUDED.designation_id,
        role_code = EXCLUDED.role_code,
        joining_date = EXCLUDED.joining_date,
        experience_years = EXCLUDED.experience_years,
        email = EXCLUDED.email,
        country = EXCLUDED.country,
        is_active = TRUE,
        salary_basic = EXCLUDED.salary_basic,
        salary_hra = EXCLUDED.salary_hra,
        salary_da = EXCLUDED.salary_da,
        salary_ta = EXCLUDED.salary_ta,
        salary_other_allowance = EXCLUDED.salary_other_allowance,
        updated_at = NOW()
  RETURNING 1
)
SELECT
  (SELECT COUNT(*) FROM teacher_insert) AS seeded_subject_teachers,
  (SELECT COUNT(*) FROM non_teaching_insert) AS seeded_non_teaching_staff;
