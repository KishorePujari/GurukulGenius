-- 076_circular_response_student_scope.sql
-- Supports ward-specific circular responses for parent accounts.

BEGIN;

ALTER TABLE circular_responses
  ADD COLUMN IF NOT EXISTS student_id uuid NULL REFERENCES students(id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'circular_responses_circular_id_profile_id_key'
  ) THEN
    ALTER TABLE circular_responses
      DROP CONSTRAINT circular_responses_circular_id_profile_id_key;
  END IF;
END $$;

DROP INDEX IF EXISTS ux_circular_responses_circular_profile_student;
CREATE UNIQUE INDEX IF NOT EXISTS ux_circular_responses_circular_profile_student
  ON circular_responses(circular_id, profile_id, COALESCE(student_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE INDEX IF NOT EXISTS idx_circular_responses_student
  ON circular_responses(student_id);

COMMIT;

