-- 056_attendance_policy_advanced_fields.sql
-- Adds advanced attendance policy configuration fields per feature spec.

BEGIN;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS attendance_sources JSONB NOT NULL DEFAULT '["MANUAL"]'::jsonb;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS allowed_statuses JSONB NOT NULL DEFAULT '["PRESENT","ABSENT","LATE","LEAVE","HALF_DAY"]'::jsonb;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS teacher_edit_window_hours INT NOT NULL DEFAULT 0;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS admin_edit_after_lock BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS require_reason_for_edit BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE attendance_policies
  ADD COLUMN IF NOT EXISTS mobile_view_mode TEXT NOT NULL DEFAULT 'GALLERY';

ALTER TABLE attendance_policies
  DROP CONSTRAINT IF EXISTS attendance_policies_mobile_view_mode_check;

ALTER TABLE attendance_policies
  ADD CONSTRAINT attendance_policies_mobile_view_mode_check
  CHECK (mobile_view_mode IN ('TABLE', 'GALLERY', 'FOCUS_CAROUSEL'));

ALTER TABLE attendance_policies
  DROP CONSTRAINT IF EXISTS attendance_policies_attendance_mode_check;

ALTER TABLE attendance_policies
  ADD CONSTRAINT attendance_policies_attendance_mode_check
  CHECK (attendance_mode IN ('DAILY', 'PERIODIC', 'EVENT_BASED', 'MIXED'));

COMMIT;
