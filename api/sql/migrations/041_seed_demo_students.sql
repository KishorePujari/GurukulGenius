-- 041_seed_demo_students.sql
-- Seeds demo students for testing across active institutions/campuses/courses/sections.
-- Idempotent via ON CONFLICT on (institution_id, student_unique_id).

WITH first_board AS (
  SELECT pb.id AS board_id
  FROM product_boards pb
  WHERE pb.is_active = TRUE
  ORDER BY pb.sort_order ASC, LOWER(pb.board_name) ASC
  LIMIT 1
),
active_years AS (
  SELECT iay.institution_id, iay.id AS academic_year_id
  FROM institution_academic_years iay
  WHERE iay.is_active = TRUE
    AND iay.is_current = TRUE
),
slots AS (
  SELECT
    i.id AS institution_id,
    c.id AS campus_id,
    ay.academic_year_id,
    cco.id AS campus_course_offering_id,
    cco.course_id,
    cs.id AS campus_course_section_id,
    ROW_NUMBER() OVER (
      PARTITION BY i.id
      ORDER BY c.name, ic.course_name, COALESCE(cs.section_name, 'NO_SECTION')
    ) AS rn
  FROM institutions i
  JOIN campuses c
    ON c.institution_id = i.id
   AND c.is_active = TRUE
  JOIN active_years ay
    ON ay.institution_id = i.id
  JOIN campus_course_offerings cco
    ON cco.campus_id = c.id
   AND cco.academic_year_id = ay.academic_year_id
   AND cco.is_active = TRUE
  JOIN institution_courses ic
    ON ic.id = cco.course_id
   AND ic.is_active = TRUE
  LEFT JOIN campus_course_sections cs
    ON cs.campus_course_offering_id = cco.id
   AND cs.is_active = TRUE
  WHERE i.is_active = TRUE
),
limited_slots AS (
  SELECT *
  FROM slots
  WHERE rn <= 24
),
seed_payload AS (
  SELECT
    ls.institution_id,
    ls.campus_id,
    ls.academic_year_id,
    ls.campus_course_offering_id,
    ls.course_id,
    ls.campus_course_section_id,
    ls.rn,
    ('DSTU' || LPAD(ls.rn::text, 4, '0')) AS student_unique_id,
    ('ADM' || LPAD(ls.rn::text, 5, '0')) AS admission_number,
    CASE (ls.rn % 12)
      WHEN 1 THEN 'Aarav'
      WHEN 2 THEN 'Vihaan'
      WHEN 3 THEN 'Aditya'
      WHEN 4 THEN 'Ishaan'
      WHEN 5 THEN 'Anaya'
      WHEN 6 THEN 'Diya'
      WHEN 7 THEN 'Myra'
      WHEN 8 THEN 'Saanvi'
      WHEN 9 THEN 'Kabir'
      WHEN 10 THEN 'Arjun'
      WHEN 11 THEN 'Riya'
      ELSE 'Meera'
    END AS first_name,
    CASE WHEN ls.rn % 5 = 0 THEN 'Kumar' ELSE NULL END AS middle_name,
    CASE (ls.rn % 10)
      WHEN 1 THEN 'Sharma'
      WHEN 2 THEN 'Verma'
      WHEN 3 THEN 'Patel'
      WHEN 4 THEN 'Reddy'
      WHEN 5 THEN 'Naik'
      WHEN 6 THEN 'Gupta'
      WHEN 7 THEN 'Das'
      WHEN 8 THEN 'Nair'
      WHEN 9 THEN 'Singh'
      ELSE 'Joshi'
    END AS last_name,
    CASE WHEN ls.rn % 2 = 0 THEN 'FEMALE' ELSE 'MALE' END AS gender,
    (DATE '2010-06-01' + ((ls.rn * 37) % 2800) * INTERVAL '1 day')::date AS dob,
    CASE (ls.rn % 8)
      WHEN 1 THEN 'A+'
      WHEN 2 THEN 'A-'
      WHEN 3 THEN 'B+'
      WHEN 4 THEN 'B-'
      WHEN 5 THEN 'AB+'
      WHEN 6 THEN 'AB-'
      WHEN 7 THEN 'O+'
      ELSE 'O-'
    END AS blood_group,
    RIGHT((8100000000::bigint + ls.rn::bigint + (ABS(('x' || SUBSTRING(REPLACE(ls.institution_id::text, '-', ''), 1, 8))::bit(32)::int) % 10000))::text, 10) AS student_mobile,
    ('student' || ls.rn::text || '@gurukul.demo') AS student_email,
    RIGHT((9100000000::bigint + ls.rn::bigint + (ABS(('x' || SUBSTRING(REPLACE(ls.institution_id::text, '-', ''), 1, 8))::bit(32)::int) % 10000))::text, 10) AS whatsapp_number,
    (100000 + ((ls.rn * 29) % 899999))::text AS pincode,
    ('FTH' || LPAD(ls.rn::text, 4, '0')) AS father_name,
    ('MTH' || LPAD(ls.rn::text, 4, '0')) AS mother_name,
    RIGHT((7600000000::bigint + ls.rn::bigint + 1000)::text, 10) AS father_mobile,
    RIGHT((7600000000::bigint + ls.rn::bigint + 5000)::text, 10) AS mother_mobile,
    ('ROLL' || LPAD(ls.rn::text, 3, '0')) AS roll_number
  FROM limited_slots ls
),
upsert_students AS (
  INSERT INTO students (
    institution_id, campus_id, student_unique_id, admission_number,
    first_name, middle_name, last_name, full_name,
    gender, date_of_birth, blood_group, profile_photo_url,
    nationality, student_mobile, student_email, whatsapp_number,
    is_active, soft_deleted, created_at, updated_at
  )
  SELECT
    sp.institution_id,
    sp.campus_id,
    sp.student_unique_id,
    sp.admission_number,
    sp.first_name,
    sp.middle_name,
    sp.last_name,
    CONCAT_WS(' ', sp.first_name, sp.middle_name, sp.last_name),
    sp.gender,
    sp.dob,
    sp.blood_group,
    NULL::text,
    'India',
    sp.student_mobile,
    sp.student_email,
    sp.whatsapp_number,
    TRUE,
    FALSE,
    NOW(),
    NOW()
  FROM seed_payload sp
  ON CONFLICT (institution_id, student_unique_id) DO UPDATE
    SET campus_id = EXCLUDED.campus_id,
        admission_number = EXCLUDED.admission_number,
        first_name = EXCLUDED.first_name,
        middle_name = EXCLUDED.middle_name,
        last_name = EXCLUDED.last_name,
        full_name = EXCLUDED.full_name,
        gender = EXCLUDED.gender,
        date_of_birth = EXCLUDED.date_of_birth,
        blood_group = EXCLUDED.blood_group,
        nationality = EXCLUDED.nationality,
        student_mobile = EXCLUDED.student_mobile,
        student_email = EXCLUDED.student_email,
        whatsapp_number = EXCLUDED.whatsapp_number,
        is_active = TRUE,
        soft_deleted = FALSE,
        updated_at = NOW()
  RETURNING id, institution_id, student_unique_id
),
resolved_students AS (
  SELECT us.id AS student_id, us.institution_id, us.student_unique_id
  FROM upsert_students us
),
upsert_govt AS (
  INSERT INTO student_government_ids (
    student_id, aadhaar_masked, aadhaar_name, aadhaar_verified, aadhaar_linked_mobile, pan_masked, created_at, updated_at
  )
  SELECT
    rs.student_id,
    ('XXXX-XXXX-' || RIGHT((100000000000::bigint + sp.rn::bigint)::text, 4)),
    CONCAT_WS(' ', sp.first_name, sp.middle_name, sp.last_name),
    FALSE,
    sp.father_mobile,
    ('XXXX-' || RIGHT(('ABCDE' || sp.rn::text), 4)),
    NOW(),
    NOW()
  FROM resolved_students rs
  JOIN seed_payload sp
    ON sp.institution_id = rs.institution_id
   AND sp.student_unique_id = rs.student_unique_id
  ON CONFLICT (student_id) DO UPDATE
    SET aadhaar_masked = EXCLUDED.aadhaar_masked,
        aadhaar_name = EXCLUDED.aadhaar_name,
        aadhaar_verified = EXCLUDED.aadhaar_verified,
        aadhaar_linked_mobile = EXCLUDED.aadhaar_linked_mobile,
        pan_masked = EXCLUDED.pan_masked,
        updated_at = NOW()
  RETURNING 1
),
upsert_contact AS (
  INSERT INTO student_contacts (
    student_id,
    current_address_line1, current_address_line2, current_city, current_district, current_state, current_pincode, current_country,
    permanent_address_line1, permanent_address_line2, permanent_city, permanent_district, permanent_state, permanent_pincode, permanent_country,
    created_at, updated_at
  )
  SELECT
    rs.student_id,
    'House ' || sp.rn::text || ', School Road',
    'Near Community Hall',
    CASE WHEN sp.rn % 2 = 0 THEN 'Bengaluru' ELSE 'Mysuru' END,
    CASE WHEN sp.rn % 2 = 0 THEN 'Bengaluru Urban' ELSE 'Mysuru' END,
    'Karnataka',
    sp.pincode,
    'India',
    'House ' || sp.rn::text || ', School Road',
    'Near Community Hall',
    CASE WHEN sp.rn % 2 = 0 THEN 'Bengaluru' ELSE 'Mysuru' END,
    CASE WHEN sp.rn % 2 = 0 THEN 'Bengaluru Urban' ELSE 'Mysuru' END,
    'Karnataka',
    sp.pincode,
    'India',
    NOW(),
    NOW()
  FROM resolved_students rs
  JOIN seed_payload sp
    ON sp.institution_id = rs.institution_id
   AND sp.student_unique_id = rs.student_unique_id
  ON CONFLICT (student_id) DO UPDATE
    SET current_address_line1 = EXCLUDED.current_address_line1,
        current_address_line2 = EXCLUDED.current_address_line2,
        current_city = EXCLUDED.current_city,
        current_district = EXCLUDED.current_district,
        current_state = EXCLUDED.current_state,
        current_pincode = EXCLUDED.current_pincode,
        current_country = EXCLUDED.current_country,
        permanent_address_line1 = EXCLUDED.permanent_address_line1,
        permanent_address_line2 = EXCLUDED.permanent_address_line2,
        permanent_city = EXCLUDED.permanent_city,
        permanent_district = EXCLUDED.permanent_district,
        permanent_state = EXCLUDED.permanent_state,
        permanent_pincode = EXCLUDED.permanent_pincode,
        permanent_country = EXCLUDED.permanent_country,
        updated_at = NOW()
  RETURNING 1
),
upsert_parents AS (
  INSERT INTO student_parents (
    student_id, parent_type, first_name, full_name, mobile_number, email, occupation, annual_income, created_at, updated_at
  )
  SELECT
    rs.student_id,
    p.parent_type,
    p.parent_name,
    p.parent_name,
    p.mobile_number,
    p.email,
    p.occupation,
    p.annual_income,
    NOW(),
    NOW()
  FROM resolved_students rs
  JOIN seed_payload sp
    ON sp.institution_id = rs.institution_id
   AND sp.student_unique_id = rs.student_unique_id
  CROSS JOIN LATERAL (
    VALUES
      ('FATHER'::text, sp.father_name, sp.father_mobile, LOWER(sp.father_name) || '@mail.test', 'Private Employee'::text, 720000::numeric),
      ('MOTHER'::text, sp.mother_name, sp.mother_mobile, LOWER(sp.mother_name) || '@mail.test', 'Teacher'::text, 540000::numeric)
  ) p(parent_type, parent_name, mobile_number, email, occupation, annual_income)
  ON CONFLICT (student_id, parent_type) DO UPDATE
    SET first_name = EXCLUDED.first_name,
        full_name = EXCLUDED.full_name,
        mobile_number = EXCLUDED.mobile_number,
        email = EXCLUDED.email,
        occupation = EXCLUDED.occupation,
        annual_income = EXCLUDED.annual_income,
        updated_at = NOW()
  RETURNING 1
),
upsert_academic AS (
  INSERT INTO student_academic_details (
    student_id, academic_year_id, institution_id, campus_id, board_id, course_id, campus_course_offering_id, campus_course_section_id,
    roll_number, stream, electives, medium_of_instruction, admission_date, admission_type, admission_category,
    is_current, is_active, created_at, updated_at
  )
  SELECT
    rs.student_id,
    sp.academic_year_id,
    sp.institution_id,
    sp.campus_id,
    fb.board_id,
    sp.course_id,
    sp.campus_course_offering_id,
    sp.campus_course_section_id,
    sp.roll_number,
    CASE WHEN sp.rn % 3 = 0 THEN 'Science' WHEN sp.rn % 3 = 1 THEN 'Commerce' ELSE 'Arts' END,
    ARRAY[]::text[],
    'English',
    CURRENT_DATE - (((sp.rn % 120) + 7)::int),
    'NEW',
    CASE WHEN sp.rn % 7 = 0 THEN 'RTE' WHEN sp.rn % 5 = 0 THEN 'MANAGEMENT' ELSE 'GENERAL' END,
    TRUE,
    TRUE,
    NOW(),
    NOW()
  FROM resolved_students rs
  JOIN seed_payload sp
    ON sp.institution_id = rs.institution_id
   AND sp.student_unique_id = rs.student_unique_id
  LEFT JOIN first_board fb ON TRUE
  ON CONFLICT (student_id, academic_year_id) DO UPDATE
    SET institution_id = EXCLUDED.institution_id,
        campus_id = EXCLUDED.campus_id,
        board_id = EXCLUDED.board_id,
        course_id = EXCLUDED.course_id,
        campus_course_offering_id = EXCLUDED.campus_course_offering_id,
        campus_course_section_id = EXCLUDED.campus_course_section_id,
        roll_number = EXCLUDED.roll_number,
        stream = EXCLUDED.stream,
        electives = EXCLUDED.electives,
        medium_of_instruction = EXCLUDED.medium_of_instruction,
        admission_date = EXCLUDED.admission_date,
        admission_type = EXCLUDED.admission_type,
        admission_category = EXCLUDED.admission_category,
        is_current = TRUE,
        is_active = TRUE,
        updated_at = NOW()
  RETURNING 1
)
SELECT
  (SELECT COUNT(*) FROM upsert_students) AS seeded_students,
  (SELECT COUNT(*) FROM upsert_academic) AS seeded_academics,
  (SELECT COUNT(*) FROM upsert_parents) AS seeded_parents;
