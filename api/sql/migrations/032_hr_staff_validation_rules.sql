-- 032_hr_staff_validation_rules.sql
-- Institution-level HR validation policy (PAN/Aadhaar/mandatory fields).

CREATE TABLE IF NOT EXISTS hr_staff_validation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  require_pan BOOLEAN NOT NULL DEFAULT FALSE,
  require_aadhaar BOOLEAN NOT NULL DEFAULT FALSE,
  require_dob BOOLEAN NOT NULL DEFAULT FALSE,
  require_gender BOOLEAN NOT NULL DEFAULT FALSE,
  require_email BOOLEAN NOT NULL DEFAULT FALSE,
  require_address BOOLEAN NOT NULL DEFAULT FALSE,
  require_emergency_contact BOOLEAN NOT NULL DEFAULT FALSE,
  require_blood_group BOOLEAN NOT NULL DEFAULT FALSE,
  require_bank_details BOOLEAN NOT NULL DEFAULT FALSE,
  require_profile_photo BOOLEAN NOT NULL DEFAULT FALSE,
  pan_regex TEXT NOT NULL DEFAULT '^[A-Z]{5}[0-9]{4}[A-Z]{1}$',
  aadhaar_regex TEXT NOT NULL DEFAULT '^[0-9]{12}$',
  email_regex TEXT NOT NULL DEFAULT '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
  mask_aadhaar_in_ui BOOLEAN NOT NULL DEFAULT TRUE,
  mandatory_docs_json JSONB NOT NULL DEFAULT '{"TEACHING":[],"NON_TEACHING":[]}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id)
);

CREATE INDEX IF NOT EXISTS idx_hr_staff_validation_rules_active
  ON hr_staff_validation_rules (institution_id, is_active);
