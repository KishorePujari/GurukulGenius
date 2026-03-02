-- 039_staff_normalized_schema.sql
-- Normalized staff + payroll + tax schema, additive to existing hr_staff_profiles.

CREATE TABLE IF NOT EXISTS staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  primary_campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  staff_unique_id TEXT NOT NULL,
  employee_code TEXT,
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT,
  full_name TEXT NOT NULL,
  gender TEXT CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
  date_of_birth DATE,
  blood_group TEXT,
  profile_photo_url TEXT,
  marital_status TEXT CHECK (marital_status IN ('SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED', 'SEPARATED', 'PREFER_NOT_TO_SAY')),
  nationality TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  soft_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, staff_unique_id),
  UNIQUE (institution_id, employee_code)
);

CREATE INDEX IF NOT EXISTS idx_staff_lookup
  ON staff (institution_id, primary_campus_id, is_active, soft_deleted, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_staff_search
  ON staff (institution_id, full_name, employee_code, staff_unique_id);

CREATE TABLE IF NOT EXISTS staff_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  mobile_primary TEXT,
  mobile_alternate TEXT,
  email_official TEXT,
  email_personal TEXT,
  whatsapp_number TEXT,
  current_address_line1 TEXT,
  current_address_line2 TEXT,
  current_city TEXT,
  current_district TEXT,
  current_state TEXT,
  current_pincode TEXT,
  current_country TEXT,
  permanent_address_line1 TEXT,
  permanent_address_line2 TEXT,
  permanent_city TEXT,
  permanent_district TEXT,
  permanent_state TEXT,
  permanent_pincode TEXT,
  permanent_country TEXT,
  emergency_contact_name TEXT,
  emergency_contact_relation TEXT,
  emergency_contact_phone TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_government_ids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  aadhaar_encrypted BYTEA,
  aadhaar_masked TEXT,
  pan_encrypted BYTEA,
  pan_masked TEXT,
  passport_encrypted BYTEA,
  passport_masked TEXT,
  driving_license_encrypted BYTEA,
  driving_license_masked TEXT,
  voter_id_encrypted BYTEA,
  voter_id_masked TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_employment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  employment_type TEXT CHECK (employment_type IN ('PERMANENT', 'CONTRACT', 'PART_TIME', 'VISITING', 'INTERN')),
  staff_category TEXT CHECK (staff_category IN ('TEACHING', 'NON_TEACHING')),
  designation_id UUID REFERENCES product_designations(id) ON DELETE SET NULL,
  department_id UUID REFERENCES product_departments(id) ON DELETE SET NULL,
  role_code TEXT REFERENCES roles(role_code) ON DELETE SET NULL,
  reporting_manager_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  joining_date DATE,
  confirmation_date DATE,
  probation_period_days INT,
  exit_date DATE,
  employment_status TEXT CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'RESIGNED', 'TERMINATED')),
  total_experience_years NUMERIC(6,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_campus_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, campus_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_primary_campus_assignment
  ON staff_campus_assignments(staff_id)
  WHERE is_primary = TRUE AND is_active = TRUE;

CREATE TABLE IF NOT EXISTS staff_teaching_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  institution_subject_id UUID REFERENCES institution_subjects(id) ON DELETE SET NULL,
  campus_course_section_id UUID REFERENCES campus_course_sections(id) ON DELETE SET NULL,
  is_class_teacher BOOLEAN NOT NULL DEFAULT FALSE,
  is_coordinator BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_teaching_assignments_lookup
  ON staff_teaching_assignments (staff_id, is_active, updated_at DESC);

CREATE TABLE IF NOT EXISTS staff_qualifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  qualification_name TEXT,
  degree_name TEXT,
  institution_name TEXT,
  completion_year INT,
  percentage_or_cgpa TEXT,
  teacher_training TEXT,
  certification_name TEXT,
  is_highest BOOLEAN NOT NULL DEFAULT FALSE,
  document_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_qualifications_lookup
  ON staff_qualifications (staff_id, is_active, completion_year DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS staff_experience_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  employer_name TEXT NOT NULL,
  role_name TEXT,
  start_date DATE,
  end_date DATE,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_payroll_structure (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  payroll_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  salary_type TEXT CHECK (salary_type IN ('MONTHLY', 'DAILY', 'HOURLY')),
  pay_frequency TEXT CHECK (pay_frequency IN ('MONTHLY', 'BIWEEKLY', 'WEEKLY')),
  ctc_amount NUMERIC(14,2),
  basic_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  hra_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  da_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ta_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  special_allowance NUMERIC(14,2) NOT NULL DEFAULT 0,
  other_allowances NUMERIC(14,2) NOT NULL DEFAULT 0,
  bonus_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  incentive_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  pf_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  pf_employee_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  pf_employer_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  pf_uan TEXT,
  esi_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  esi_number TEXT,
  pt_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  tds_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  loan_deduction_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  other_deduction_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  hold_salary BOOLEAN NOT NULL DEFAULT FALSE,
  hold_salary_reason TEXT,
  salary_payment_mode TEXT CHECK (salary_payment_mode IN ('BANK_TRANSFER', 'CASH', 'CHEQUE')),
  effective_from DATE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_payroll_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  effective_date DATE NOT NULL,
  previous_gross NUMERIC(14,2),
  new_gross NUMERIC(14,2),
  revision_reason TEXT,
  approved_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_bank_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  account_holder_name TEXT,
  bank_name TEXT,
  account_number_encrypted BYTEA,
  account_number_masked TEXT,
  ifsc_code TEXT,
  branch_name TEXT,
  upi_id TEXT,
  cancelled_cheque_url TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_attendance_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  attendance_mode TEXT CHECK (attendance_mode IN ('BIOMETRIC', 'RFID', 'MANUAL', 'GEO')),
  shift_start_time TIME,
  shift_end_time TIME,
  weekly_off_pattern TEXT,
  late_mark_rules TEXT,
  overtime_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_leave_balance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL,
  balance_days NUMERIC(8,2) NOT NULL DEFAULT 0,
  carry_forward_days NUMERIC(8,2) NOT NULL DEFAULT 0,
  as_of_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, leave_type, as_of_date)
);

CREATE TABLE IF NOT EXISTS staff_statutory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES staff(id) ON DELETE CASCADE,
  pf_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  pf_uan TEXT,
  pf_joining_date DATE,
  esi_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  esi_ip_number TEXT,
  pt_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  pt_state_code TEXT,
  lwf_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  gratuity_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_policy_id TEXT,
  nominee_name TEXT,
  nominee_relation TEXT,
  nominee_dob DATE,
  nominee_aadhaar_encrypted BYTEA,
  nominee_aadhaar_masked TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_it_declaration (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  financial_year TEXT NOT NULL,
  tax_regime TEXT CHECK (tax_regime IN ('OLD', 'NEW')),
  declared_80c NUMERIC(14,2) NOT NULL DEFAULT 0,
  declared_80d NUMERIC(14,2) NOT NULL DEFAULT 0,
  declared_80e NUMERIC(14,2) NOT NULL DEFAULT 0,
  declared_80g NUMERIC(14,2) NOT NULL DEFAULT 0,
  declared_nps_80ccd NUMERIC(14,2) NOT NULL DEFAULT 0,
  hra_rent_amount NUMERIC(14,2),
  hra_landlord_pan TEXT,
  home_loan_interest NUMERIC(14,2),
  other_exemptions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_submitted BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, financial_year)
);

CREATE TABLE IF NOT EXISTS staff_it_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  financial_year TEXT NOT NULL,
  proof_type TEXT NOT NULL,
  declared_amount NUMERIC(14,2),
  proof_file_url TEXT,
  submitted_date DATE,
  verified_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  verified_date DATE,
  verified_amount NUMERIC(14,2),
  verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  comments TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_it_proofs_lookup
  ON staff_it_proofs (staff_id, financial_year, verification_status, submitted_date DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS staff_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  document_number TEXT,
  file_url TEXT,
  issue_date DATE,
  expiry_date DATE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  verified_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  verified_date DATE,
  remarks TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_documents_lookup
  ON staff_documents (staff_id, document_type, status, expiry_date);

CREATE TABLE IF NOT EXISTS staff_appraisal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  appraisal_cycle TEXT,
  kpi_template_id TEXT,
  goals_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  achievements_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  rating NUMERIC(5,2),
  feedback_notes TEXT,
  promotion_recommendation TEXT,
  salary_increment_proposal NUMERIC(14,2),
  approval_status TEXT CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED')),
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  run_month DATE NOT NULL,
  run_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PROCESSING', 'REVIEW', 'APPROVED', 'PAID', 'CANCELLED')),
  notes TEXT,
  processed_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, run_code)
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_lookup
  ON payroll_runs (institution_id, campus_id, run_month DESC, status);

CREATE TABLE IF NOT EXISTS payroll_run_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  basic_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  allowances_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  deductions_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  gross_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  net_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  tds_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  pt_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  esi_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  pf_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_on_hold BOOLEAN NOT NULL DEFAULT FALSE,
  hold_reason TEXT,
  payment_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payroll_run_id, staff_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_run_items_lookup
  ON payroll_run_items (payroll_run_id, staff_id, is_on_hold);

CREATE TABLE IF NOT EXISTS payslips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_item_id UUID NOT NULL UNIQUE REFERENCES payroll_run_items(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  run_month DATE NOT NULL,
  file_url TEXT,
  generated_at TIMESTAMPTZ,
  downloaded_count INT NOT NULL DEFAULT 0,
  last_downloaded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  actor_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  actor_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  event_code TEXT NOT NULL,
  field_name TEXT,
  old_value TEXT,
  new_value TEXT,
  reason TEXT,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_audit_logs_lookup
  ON staff_audit_logs (staff_id, event_code, created_at DESC);

-- Backfill: hr_staff_profiles -> normalized tables (idempotent on UNIQUE keys).
WITH src AS (
  SELECT
    h.*,
    ('STF' || LPAD(ROW_NUMBER() OVER (PARTITION BY h.institution_id ORDER BY h.created_at, h.id)::text, 5, '0')) AS generated_unique
  FROM hr_staff_profiles h
)
INSERT INTO staff (
  institution_id, primary_campus_id, staff_unique_id, employee_code,
  first_name, middle_name, last_name, full_name, gender, date_of_birth, blood_group, profile_photo_url, nationality,
  is_active, soft_deleted, created_by, updated_by, created_at, updated_at
)
SELECT
  s.institution_id,
  s.campus_id,
  COALESCE(NULLIF(s.staff_code, ''), s.generated_unique),
  NULLIF(s.staff_code, ''),
  s.first_name,
  s.middle_name,
  s.last_name,
  s.full_name,
  s.gender,
  s.date_of_birth,
  NULL::text,
  s.profile_photo_url,
  s.country,
  COALESCE(s.is_active, TRUE),
  FALSE,
  s.created_by,
  s.updated_by,
  s.created_at,
  s.updated_at
FROM src s
ON CONFLICT (institution_id, staff_unique_id) DO UPDATE
  SET primary_campus_id = EXCLUDED.primary_campus_id,
      employee_code = EXCLUDED.employee_code,
      first_name = EXCLUDED.first_name,
      middle_name = EXCLUDED.middle_name,
      last_name = EXCLUDED.last_name,
      full_name = EXCLUDED.full_name,
      gender = EXCLUDED.gender,
      date_of_birth = EXCLUDED.date_of_birth,
      profile_photo_url = EXCLUDED.profile_photo_url,
      nationality = EXCLUDED.nationality,
      is_active = EXCLUDED.is_active,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

INSERT INTO staff_contacts (
  staff_id, mobile_primary, email_official,
  current_address_line1, current_address_line2, current_city, current_state, current_pincode, current_country,
  emergency_contact_name, emergency_contact_phone, created_by, updated_by, created_at, updated_at
)
SELECT
  st.id,
  h.mobile_number,
  h.email,
  h.address_line1,
  h.address_line2,
  h.city,
  h.state,
  h.postal_code,
  h.country,
  h.emergency_contact_name,
  h.emergency_contact_mobile,
  h.created_by,
  h.updated_by,
  h.created_at,
  h.updated_at
FROM hr_staff_profiles h
JOIN staff st
  ON st.institution_id = h.institution_id
 AND st.staff_unique_id = h.staff_code
ON CONFLICT (staff_id) DO UPDATE
  SET mobile_primary = EXCLUDED.mobile_primary,
      email_official = EXCLUDED.email_official,
      current_address_line1 = EXCLUDED.current_address_line1,
      current_address_line2 = EXCLUDED.current_address_line2,
      current_city = EXCLUDED.current_city,
      current_state = EXCLUDED.current_state,
      current_pincode = EXCLUDED.current_pincode,
      current_country = EXCLUDED.current_country,
      emergency_contact_name = EXCLUDED.emergency_contact_name,
      emergency_contact_phone = EXCLUDED.emergency_contact_phone,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

INSERT INTO staff_government_ids (
  staff_id, aadhaar_masked, pan_masked, created_by, updated_by, created_at, updated_at
)
SELECT
  st.id,
  CASE WHEN NULLIF(h.aadhaar_number, '') IS NULL THEN NULL ELSE 'XXXX-XXXX-' || RIGHT(h.aadhaar_number, 4) END,
  CASE WHEN NULLIF(h.pan_number, '') IS NULL THEN NULL ELSE 'XXXX-' || RIGHT(UPPER(h.pan_number), 4) END,
  h.created_by,
  h.updated_by,
  h.created_at,
  h.updated_at
FROM hr_staff_profiles h
JOIN staff st
  ON st.institution_id = h.institution_id
 AND st.staff_unique_id = h.staff_code
ON CONFLICT (staff_id) DO UPDATE
  SET aadhaar_masked = EXCLUDED.aadhaar_masked,
      pan_masked = EXCLUDED.pan_masked,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

INSERT INTO staff_employment (
  staff_id, employment_type, staff_category, designation_id, department_id, role_code,
  joining_date, total_experience_years, employment_status, created_by, updated_by, created_at, updated_at
)
SELECT
  st.id,
  CASE
    WHEN UPPER(COALESCE(h.employment_type, '')) IN ('PERMANENT', 'CONTRACT', 'PART_TIME', 'VISITING', 'INTERN') THEN UPPER(h.employment_type)
    WHEN UPPER(COALESCE(h.employment_type, '')) = 'FULL_TIME' THEN 'PERMANENT'
    ELSE NULL
  END,
  CASE WHEN h.staff_type = 'TEACHING' THEN 'TEACHING' ELSE 'NON_TEACHING' END,
  h.designation_id,
  h.department_id,
  h.role_code,
  h.joining_date,
  COALESCE(h.experience_years, 0),
  CASE WHEN COALESCE(h.is_active, TRUE) THEN 'ACTIVE' ELSE 'RESIGNED' END,
  h.created_by,
  h.updated_by,
  h.created_at,
  h.updated_at
FROM hr_staff_profiles h
JOIN staff st
  ON st.institution_id = h.institution_id
 AND st.staff_unique_id = h.staff_code
ON CONFLICT (staff_id) DO UPDATE
  SET employment_type = EXCLUDED.employment_type,
      staff_category = EXCLUDED.staff_category,
      designation_id = EXCLUDED.designation_id,
      department_id = EXCLUDED.department_id,
      role_code = EXCLUDED.role_code,
      joining_date = EXCLUDED.joining_date,
      total_experience_years = EXCLUDED.total_experience_years,
      employment_status = EXCLUDED.employment_status,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

INSERT INTO staff_campus_assignments (
  staff_id, campus_id, is_primary, is_active, created_by, updated_by, created_at, updated_at
)
SELECT
  st.id,
  h.campus_id,
  TRUE,
  COALESCE(h.is_active, TRUE),
  h.created_by,
  h.updated_by,
  h.created_at,
  h.updated_at
FROM hr_staff_profiles h
JOIN staff st
  ON st.institution_id = h.institution_id
 AND st.staff_unique_id = h.staff_code
WHERE h.campus_id IS NOT NULL
ON CONFLICT (staff_id, campus_id) DO UPDATE
  SET is_primary = EXCLUDED.is_primary,
      is_active = EXCLUDED.is_active,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

INSERT INTO staff_payroll_structure (
  staff_id, payroll_enabled, salary_type, pay_frequency, basic_pay, hra_amount, da_amount, ta_amount, other_allowances,
  pf_enabled, esi_enabled, esi_number, other_deduction_amount, effective_from, created_by, updated_by, created_at, updated_at
)
SELECT
  st.id,
  TRUE,
  'MONTHLY',
  'MONTHLY',
  COALESCE(h.salary_basic, 0),
  COALESCE(h.salary_hra, 0),
  COALESCE(h.salary_da, 0),
  COALESCE(h.salary_ta, 0),
  COALESCE(h.salary_other_allowance, 0),
  CASE WHEN NULLIF(h.pf_number, '') IS NULL THEN FALSE ELSE TRUE END,
  CASE WHEN NULLIF(h.esi_number, '') IS NULL THEN FALSE ELSE TRUE END,
  h.esi_number,
  COALESCE(h.salary_deduction_other, 0),
  h.joining_date,
  h.created_by,
  h.updated_by,
  h.created_at,
  h.updated_at
FROM hr_staff_profiles h
JOIN staff st
  ON st.institution_id = h.institution_id
 AND st.staff_unique_id = h.staff_code
ON CONFLICT (staff_id) DO UPDATE
  SET payroll_enabled = EXCLUDED.payroll_enabled,
      salary_type = EXCLUDED.salary_type,
      pay_frequency = EXCLUDED.pay_frequency,
      basic_pay = EXCLUDED.basic_pay,
      hra_amount = EXCLUDED.hra_amount,
      da_amount = EXCLUDED.da_amount,
      ta_amount = EXCLUDED.ta_amount,
      other_allowances = EXCLUDED.other_allowances,
      pf_enabled = EXCLUDED.pf_enabled,
      esi_enabled = EXCLUDED.esi_enabled,
      esi_number = EXCLUDED.esi_number,
      other_deduction_amount = EXCLUDED.other_deduction_amount,
      effective_from = EXCLUDED.effective_from,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

INSERT INTO staff_bank_details (
  staff_id, account_holder_name, bank_name, ifsc_code, branch_name, created_by, updated_by, created_at, updated_at
)
SELECT
  st.id,
  h.bank_account_name,
  h.bank_name,
  h.bank_ifsc,
  h.bank_branch,
  h.created_by,
  h.updated_by,
  h.created_at,
  h.updated_at
FROM hr_staff_profiles h
JOIN staff st
  ON st.institution_id = h.institution_id
 AND st.staff_unique_id = h.staff_code
ON CONFLICT (staff_id) DO UPDATE
  SET account_holder_name = EXCLUDED.account_holder_name,
      bank_name = EXCLUDED.bank_name,
      ifsc_code = EXCLUDED.ifsc_code,
      branch_name = EXCLUDED.branch_name,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();
