-- 038_student_management_schema.sql
-- Normalized student domain schema with sensitive-data segregation.

CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  student_unique_id TEXT NOT NULL,
  admission_number TEXT,
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT,
  full_name TEXT NOT NULL,
  gender TEXT CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
  date_of_birth DATE,
  blood_group TEXT,
  profile_photo_url TEXT,
  nationality TEXT,
  student_mobile TEXT,
  student_email TEXT,
  whatsapp_number TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  soft_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, student_unique_id),
  UNIQUE (institution_id, admission_number)
);

CREATE INDEX IF NOT EXISTS idx_students_lookup
  ON students (institution_id, campus_id, is_active, soft_deleted, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_students_search
  ON students (institution_id, full_name, admission_number, student_unique_id, student_mobile);

CREATE TABLE IF NOT EXISTS student_government_ids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  aadhaar_encrypted BYTEA,
  aadhaar_masked TEXT,
  aadhaar_name TEXT,
  aadhaar_verified BOOLEAN NOT NULL DEFAULT FALSE,
  aadhaar_linked_mobile TEXT,
  pan_encrypted BYTEA,
  pan_masked TEXT,
  passport_encrypted BYTEA,
  passport_masked TEXT,
  voter_id_encrypted BYTEA,
  voter_id_masked TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_social_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  religion TEXT,
  caste TEXT,
  category TEXT CHECK (category IN ('GENERAL', 'OBC', 'SC', 'ST', 'EWS')),
  sub_caste TEXT,
  minority_status BOOLEAN,
  economically_weaker_section BOOLEAN,
  disability_status BOOLEAN,
  disability_type TEXT,
  rte_beneficiary BOOLEAN,
  income_certificate_number TEXT,
  caste_certificate_number TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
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
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_type TEXT NOT NULL CHECK (parent_type IN ('FATHER', 'MOTHER')),
  first_name TEXT,
  middle_name TEXT,
  last_name TEXT,
  full_name TEXT,
  mobile_number TEXT,
  email TEXT,
  occupation TEXT,
  employer_name TEXT,
  qualification TEXT,
  annual_income NUMERIC(14,2),
  aadhaar_encrypted BYTEA,
  aadhaar_masked TEXT,
  pan_encrypted BYTEA,
  pan_masked TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, parent_type)
);

CREATE TABLE IF NOT EXISTS student_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  guardian_name TEXT,
  relation_to_student TEXT,
  mobile TEXT,
  email TEXT,
  address TEXT,
  occupation TEXT,
  aadhaar_encrypted BYTEA,
  aadhaar_masked TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_guardians_lookup
  ON student_guardians (student_id, is_active, updated_at DESC);

CREATE TABLE IF NOT EXISTS student_academic_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_year_id UUID REFERENCES institution_academic_years(id) ON DELETE SET NULL,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  board_id UUID REFERENCES product_boards(id) ON DELETE SET NULL,
  course_id UUID REFERENCES institution_courses(id) ON DELETE SET NULL,
  campus_course_offering_id UUID REFERENCES campus_course_offerings(id) ON DELETE SET NULL,
  campus_course_section_id UUID REFERENCES campus_course_sections(id) ON DELETE SET NULL,
  roll_number TEXT,
  stream TEXT,
  electives TEXT[] NOT NULL DEFAULT '{}'::text[],
  medium_of_instruction TEXT,
  admission_date DATE,
  admission_type TEXT CHECK (admission_type IN ('NEW', 'TRANSFER', 'RE_ADMISSION')),
  admission_category TEXT,
  previous_school_name TEXT,
  previous_school_board TEXT,
  tc_number TEXT,
  tc_date DATE,
  previous_year_marks_percent NUMERIC(6,2),
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, academic_year_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_current_academic
  ON student_academic_details(student_id)
  WHERE is_current = TRUE AND is_active = TRUE;

CREATE TABLE IF NOT EXISTS student_transport (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  transport_required BOOLEAN NOT NULL DEFAULT FALSE,
  route_id UUID,
  pickup_point TEXT,
  drop_point TEXT,
  bus_id UUID,
  rfid_card_number TEXT,
  commute_type TEXT CHECK (commute_type IN ('ONE_WAY', 'TWO_WAY')),
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_health (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  blood_group TEXT,
  allergies TEXT,
  chronic_illness TEXT,
  special_needs TEXT,
  disability_type TEXT,
  regular_medication TEXT,
  doctor_name TEXT,
  emergency_contact TEXT,
  immunization_record_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  health_insurance_details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_hostel (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  hostel_required BOOLEAN NOT NULL DEFAULT FALSE,
  room_number TEXT,
  warden_staff_id UUID REFERENCES hr_staff_profiles(id) ON DELETE SET NULL,
  mess_type TEXT CHECK (mess_type IN ('VEG', 'NON_VEG', 'EGGETARIAN', 'MIXED')),
  guardian_local_contact TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_scholarship (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  scholarship_name TEXT NOT NULL,
  provider_name TEXT,
  reference_number TEXT,
  amount NUMERIC(14,2),
  start_date DATE,
  end_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_scholarship_lookup
  ON student_scholarship (student_id, is_active, updated_at DESC);

CREATE TABLE IF NOT EXISTS student_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  document_label TEXT,
  file_url TEXT NOT NULL,
  file_name TEXT,
  mime_type TEXT,
  issue_date DATE,
  expiry_date DATE,
  verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  verified_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  remarks TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_documents_lookup
  ON student_documents (student_id, document_type, is_active, verification_status, expiry_date);

CREATE TABLE IF NOT EXISTS student_behaviour (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('BEHAVIOUR_NOTE', 'DISCIPLINE_INCIDENT', 'REWARD', 'WARNING', 'COUNSELOR_NOTE')),
  severity TEXT CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  event_date DATE NOT NULL DEFAULT CURRENT_DATE,
  summary TEXT NOT NULL,
  notes TEXT,
  action_taken TEXT,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_behaviour_lookup
  ON student_behaviour (student_id, event_date DESC, event_type);

CREATE TABLE IF NOT EXISTS student_consent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL,
  consent_given BOOLEAN NOT NULL,
  consent_text TEXT,
  consent_source TEXT,
  consented_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_consent_logs_lookup
  ON student_consent_logs (student_id, consent_type, consented_at DESC);

CREATE TABLE IF NOT EXISTS student_sensitive_access_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  actor_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  actor_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  field_name TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('READ', 'WRITE', 'MASKED_READ', 'EXPORT')),
  access_reason TEXT,
  request_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_sensitive_access_audit_lookup
  ON student_sensitive_access_audit (student_id, field_name, created_at DESC);
