-- 051_attendance_policy_master_upgrade.sql
-- Convert attendance policy to a master-friendly model.

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS policy_code TEXT;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 100;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_attendance_policies_institution_policy_code'
  ) THEN
    ALTER TABLE attendance_policies
      ADD CONSTRAINT uq_attendance_policies_institution_policy_code
      UNIQUE (institution_id, policy_code);
  END IF;
END
$$;

-- Expand mode options for master configuration.
ALTER TABLE attendance_policies
  DROP CONSTRAINT IF EXISTS attendance_policies_attendance_mode_check;

ALTER TABLE attendance_policies
  ADD CONSTRAINT attendance_policies_attendance_mode_check
  CHECK (attendance_mode IN ('DAILY', 'PERIODIC', 'EVENT_BASED'));

CREATE INDEX IF NOT EXISTS idx_attendance_policies_master_lookup
  ON attendance_policies (institution_id, is_active, sort_order, policy_name);
