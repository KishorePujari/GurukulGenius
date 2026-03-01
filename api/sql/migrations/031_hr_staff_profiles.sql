-- 031_hr_staff_profiles.sql
-- Staff directory foundation aligned with HR and payroll workflows.

CREATE TABLE IF NOT EXISTS hr_staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  staff_code TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT,
  full_name TEXT NOT NULL,
  staff_type TEXT NOT NULL CHECK (staff_type IN ('TEACHING', 'NON_TEACHING')),
  employment_type TEXT,
  department_id UUID REFERENCES product_departments(id) ON DELETE SET NULL,
  designation_id UUID REFERENCES product_designations(id) ON DELETE SET NULL,
  role_code TEXT REFERENCES roles(role_code) ON DELETE SET NULL,
  joining_date DATE,
  experience_years NUMERIC(6,2) NOT NULL DEFAULT 0,
  date_of_birth DATE,
  gender TEXT CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
  email TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  country TEXT,
  emergency_contact_name TEXT,
  emergency_contact_mobile TEXT,
  aadhaar_number TEXT,
  pf_number TEXT,
  esi_number TEXT,
  pan_number TEXT,
  bank_account_name TEXT,
  bank_account_number TEXT,
  bank_ifsc TEXT,
  bank_name TEXT,
  bank_branch TEXT,
  salary_basic NUMERIC(12,2) NOT NULL DEFAULT 0,
  salary_da NUMERIC(12,2) NOT NULL DEFAULT 0,
  salary_ta NUMERIC(12,2) NOT NULL DEFAULT 0,
  salary_hra NUMERIC(12,2) NOT NULL DEFAULT 0,
  salary_other_allowance NUMERIC(12,2) NOT NULL DEFAULT 0,
  salary_deduction_pf NUMERIC(12,2) NOT NULL DEFAULT 0,
  salary_deduction_other NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, staff_code)
);

CREATE INDEX IF NOT EXISTS idx_hr_staff_profiles_lookup
  ON hr_staff_profiles (institution_id, campus_id, staff_type, is_active, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_hr_staff_profiles_search
  ON hr_staff_profiles (institution_id, full_name, mobile_number, staff_code);
