-- 069_students_field_policy.sql
-- Student field policy tables (software/institution/board) + audit trail

BEGIN;

CREATE TABLE IF NOT EXISTS student_field_policy_software (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  field_key TEXT NOT NULL UNIQUE,
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  required BOOLEAN NOT NULL DEFAULT FALSE,
  editable BOOLEAN NOT NULL DEFAULT TRUE,
  default_value_json JSONB,
  validation_rule_json JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_field_policy_software_active
  ON student_field_policy_software (is_active, field_key);

CREATE TABLE IF NOT EXISTS student_field_policy_institution (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  visible_override BOOLEAN,
  required_override BOOLEAN,
  editable_override BOOLEAN,
  default_value_override_json JSONB,
  validation_rule_override_json JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_student_field_policy_institution_scope
  ON student_field_policy_institution (institution_id, is_active, field_key);

CREATE TABLE IF NOT EXISTS student_field_policy_board (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  board_id UUID NOT NULL REFERENCES product_boards(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  visible_override BOOLEAN,
  required_override BOOLEAN,
  editable_override BOOLEAN,
  default_value_override_json JSONB,
  validation_rule_override_json JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, board_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_student_field_policy_board_scope
  ON student_field_policy_board (institution_id, board_id, is_active, field_key);

CREATE TABLE IF NOT EXISTS student_field_policy_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type TEXT NOT NULL CHECK (scope_type IN ('SOFTWARE', 'INSTITUTION', 'BOARD')),
  scope_ref_id UUID,
  field_key TEXT NOT NULL,
  old_value_json JSONB,
  new_value_json JSONB,
  changed_by UUID,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_field_policy_audit_scope
  ON student_field_policy_audit (scope_type, scope_ref_id, changed_at DESC);

COMMIT;
