-- 010_demo_auth_seed.sql
-- Demo data for login and profile switching.

WITH upsert_institution AS (
  INSERT INTO institutions (code, name, timezone, otp_login_enabled, is_active)
  VALUES ('DEMO_SCHOOL', 'Gurukul Genius Demo School', 'Asia/Kolkata', TRUE, TRUE)
  ON CONFLICT (code) DO UPDATE
    SET name = EXCLUDED.name,
        timezone = EXCLUDED.timezone,
        otp_login_enabled = EXCLUDED.otp_login_enabled,
        is_active = TRUE,
        updated_at = NOW()
  RETURNING id
), pick_institution AS (
  SELECT id FROM upsert_institution
  UNION ALL
  SELECT id FROM institutions WHERE code = 'DEMO_SCHOOL' LIMIT 1
), upsert_campus_1 AS (
  INSERT INTO campuses (institution_id, code, name, is_active)
  SELECT id, 'CAMPUS_01', 'Main Campus', TRUE FROM pick_institution
  ON CONFLICT (institution_id, code) DO UPDATE
    SET name = EXCLUDED.name,
        is_active = TRUE,
        updated_at = NOW()
  RETURNING id
), upsert_campus_2 AS (
  INSERT INTO campuses (institution_id, code, name, is_active)
  SELECT id, 'CAMPUS_02', 'North Campus', TRUE FROM pick_institution
  ON CONFLICT (institution_id, code) DO UPDATE
    SET name = EXCLUDED.name,
        is_active = TRUE,
        updated_at = NOW()
  RETURNING id
), upsert_campus_3 AS (
  INSERT INTO campuses (institution_id, code, name, is_active)
  SELECT id, 'CAMPUS_03', 'South Campus', TRUE FROM pick_institution
  ON CONFLICT (institution_id, code) DO UPDATE
    SET name = EXCLUDED.name,
        is_active = TRUE,
        updated_at = NOW()
  RETURNING id
)
SELECT 1;

INSERT INTO roles (role_code, role_name, role_scope, is_system, is_active)
VALUES
  ('SUPER_ADMIN', 'Super Admin', 'INSTITUTION', TRUE, TRUE),
  ('CAMPUS_ADMIN', 'Campus Admin', 'CAMPUS', TRUE, TRUE),
  ('PRINCIPAL', 'Principal', 'CAMPUS', TRUE, TRUE)
ON CONFLICT (role_code) DO UPDATE
  SET role_name = EXCLUDED.role_name,
      role_scope = EXCLUDED.role_scope,
      is_active = TRUE,
      updated_at = NOW();

INSERT INTO auth_accounts (mobile, password_hash, is_mobile_verified, is_locked, failed_attempts, is_active)
VALUES ('9999999999', crypt('Admin@123', gen_salt('bf')), TRUE, FALSE, 0, TRUE)
ON CONFLICT (mobile) DO UPDATE
  SET password_hash = crypt('Admin@123', gen_salt('bf')),
      is_mobile_verified = TRUE,
      is_locked = FALSE,
      failed_attempts = 0,
      is_active = TRUE,
      updated_at = NOW();

WITH account_cte AS (
  SELECT id AS account_id FROM auth_accounts WHERE mobile = '9999999999'
), institution_cte AS (
  SELECT id AS institution_id FROM institutions WHERE code = 'DEMO_SCHOOL'
), campus1_cte AS (
  SELECT c.id AS campus_id
  FROM campuses c
  JOIN institutions i ON i.id = c.institution_id
  WHERE i.code = 'DEMO_SCHOOL' AND c.code = 'CAMPUS_01'
), campus2_cte AS (
  SELECT c.id AS campus_id
  FROM campuses c
  JOIN institutions i ON i.id = c.institution_id
  WHERE i.code = 'DEMO_SCHOOL' AND c.code = 'CAMPUS_02'
), campus3_cte AS (
  SELECT c.id AS campus_id
  FROM campuses c
  JOIN institutions i ON i.id = c.institution_id
  WHERE i.code = 'DEMO_SCHOOL' AND c.code = 'CAMPUS_03'
)
INSERT INTO auth_profiles (account_id, institution_id, campus_id, display_name, profile_type, is_default, is_active)
SELECT account_cte.account_id, institution_cte.institution_id, campus1_cte.campus_id, 'Kishore Pujari', 'STAFF', TRUE, TRUE
FROM account_cte, institution_cte, campus1_cte
WHERE NOT EXISTS (
  SELECT 1 FROM auth_profiles p
  WHERE p.account_id = account_cte.account_id
    AND p.institution_id = institution_cte.institution_id
    AND p.campus_id = campus1_cte.campus_id
)
UNION ALL
SELECT account_cte.account_id, institution_cte.institution_id, campus2_cte.campus_id, 'Kishore Pujari', 'STAFF', FALSE, TRUE
FROM account_cte, institution_cte, campus2_cte
WHERE NOT EXISTS (
  SELECT 1 FROM auth_profiles p
  WHERE p.account_id = account_cte.account_id
    AND p.institution_id = institution_cte.institution_id
    AND p.campus_id = campus2_cte.campus_id
)
UNION ALL
SELECT account_cte.account_id, institution_cte.institution_id, campus3_cte.campus_id, 'Kishore Pujari', 'STAFF', FALSE, TRUE
FROM account_cte, institution_cte, campus3_cte
WHERE NOT EXISTS (
  SELECT 1 FROM auth_profiles p
  WHERE p.account_id = account_cte.account_id
    AND p.institution_id = institution_cte.institution_id
    AND p.campus_id = campus3_cte.campus_id
);

WITH account_cte AS (
  SELECT id AS account_id FROM auth_accounts WHERE mobile = '9999999999'
), p1 AS (
  SELECT p.id AS profile_id
  FROM auth_profiles p
  JOIN campuses c ON c.id = p.campus_id
  WHERE p.account_id = (SELECT account_id FROM account_cte)
    AND c.code = 'CAMPUS_01'
  LIMIT 1
), p2 AS (
  SELECT p.id AS profile_id
  FROM auth_profiles p
  JOIN campuses c ON c.id = p.campus_id
  WHERE p.account_id = (SELECT account_id FROM account_cte)
    AND c.code = 'CAMPUS_02'
  LIMIT 1
), p3 AS (
  SELECT p.id AS profile_id
  FROM auth_profiles p
  JOIN campuses c ON c.id = p.campus_id
  WHERE p.account_id = (SELECT account_id FROM account_cte)
    AND c.code = 'CAMPUS_03'
  LIMIT 1
), r1 AS (
  SELECT id AS role_id FROM roles WHERE role_code = 'SUPER_ADMIN'
), r2 AS (
  SELECT id AS role_id FROM roles WHERE role_code = 'CAMPUS_ADMIN'
), r3 AS (
  SELECT id AS role_id FROM roles WHERE role_code = 'PRINCIPAL'
)
INSERT INTO auth_profile_roles (profile_id, role_id, is_primary, is_active)
SELECT p1.profile_id, r1.role_id, TRUE, TRUE FROM p1, r1
WHERE NOT EXISTS (
  SELECT 1 FROM auth_profile_roles apr
  WHERE apr.profile_id = p1.profile_id AND apr.role_id = r1.role_id
)
UNION ALL
SELECT p2.profile_id, r2.role_id, TRUE, TRUE FROM p2, r2
WHERE NOT EXISTS (
  SELECT 1 FROM auth_profile_roles apr
  WHERE apr.profile_id = p2.profile_id AND apr.role_id = r2.role_id
)
UNION ALL
SELECT p3.profile_id, r3.role_id, TRUE, TRUE FROM p3, r3
WHERE NOT EXISTS (
  SELECT 1 FROM auth_profile_roles apr
  WHERE apr.profile_id = p3.profile_id AND apr.role_id = r3.role_id
);
