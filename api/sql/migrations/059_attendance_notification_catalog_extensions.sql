-- 059_attendance_notification_catalog_extensions.sql
-- Adds attendance-specific alert codes for scenario automation and policy/pref control.

BEGIN;

INSERT INTO notification_catalog
  (notification_code, notification_name, description, feature_code, default_enabled, default_user_editable, sort_order, is_active)
VALUES
  ('STUDENT_ABSENT_ALERT', 'Student Absent Alert', 'Parent alert when student is marked absent', 'ATTENDANCE_REMINDER_ENGINE', TRUE, TRUE, 94, TRUE)
ON CONFLICT (notification_code) DO UPDATE
  SET notification_name = EXCLUDED.notification_name,
      description = EXCLUDED.description,
      feature_code = EXCLUDED.feature_code,
      default_enabled = EXCLUDED.default_enabled,
      default_user_editable = EXCLUDED.default_user_editable,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

COMMIT;
