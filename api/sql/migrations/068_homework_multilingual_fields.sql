-- 068_homework_multilingual_fields.sql
-- Adds multilingual content markers for homework assignments.

BEGIN;

ALTER TABLE homework
  ADD COLUMN IF NOT EXISTS content_language_code TEXT NOT NULL DEFAULT 'en-IN',
  ADD COLUMN IF NOT EXISTS secondary_language_code TEXT;

CREATE INDEX IF NOT EXISTS idx_homework_language
  ON homework (institution_id, content_language_code)
  WHERE is_active = TRUE;

COMMIT;
