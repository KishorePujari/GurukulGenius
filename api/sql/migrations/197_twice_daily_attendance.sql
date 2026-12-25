ALTER TABLE attendance_policies
  ADD COLUMN afternoon_start time NOT NULL DEFAULT '12:00',
  DROP CONSTRAINT attendance_policies_attendance_mode_check;
ALTER TABLE attendance_policies ADD CONSTRAINT attendance_policies_attendance_mode_check
  CHECK (attendance_mode IN ('DAILY', 'TWICE_DAILY', 'PERIODIC', 'EVENT_BASED', 'MIXED'));
