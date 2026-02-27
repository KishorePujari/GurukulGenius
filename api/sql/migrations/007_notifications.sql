-- 007_notifications.sql
-- Notification governance hierarchy:
--   1) Software defaults (catalog + role defaults)
--   2) Institution overrides
--   3) User/profile overrides
-- Effective state is still gated by feature_flags.

CREATE TABLE IF NOT EXISTS notification_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_code TEXT UNIQUE NOT NULL,
  notification_name TEXT NOT NULL,
  description TEXT,
  feature_code TEXT NOT NULL,
  default_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  default_user_editable BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_role_policy_defaults (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_code TEXT NOT NULL REFERENCES notification_catalog(notification_code) ON DELETE CASCADE,
  role_code TEXT NOT NULL DEFAULT '*',
  policy_mode TEXT NOT NULL CHECK (policy_mode IN ('INHERIT', 'MANDATORY_ON', 'MANDATORY_OFF', 'USER_CONTROLLED')),
  default_enabled_override BOOLEAN,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (notification_code, role_code)
);

CREATE TABLE IF NOT EXISTS institution_notification_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  notification_code TEXT NOT NULL REFERENCES notification_catalog(notification_code) ON DELETE CASCADE,
  role_code TEXT NOT NULL DEFAULT '*',
  policy_mode TEXT NOT NULL CHECK (policy_mode IN ('INHERIT', 'MANDATORY_ON', 'MANDATORY_OFF', 'USER_CONTROLLED')),
  default_enabled_override BOOLEAN,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, notification_code, role_code)
);

CREATE TABLE IF NOT EXISTS user_notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  notification_code TEXT NOT NULL REFERENCES notification_catalog(notification_code) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, notification_code)
);

CREATE INDEX IF NOT EXISTS idx_user_notif_pref_account ON user_notification_preferences(account_id);
CREATE INDEX IF NOT EXISTS idx_user_notif_pref_profile ON user_notification_preferences(profile_id);
CREATE INDEX IF NOT EXISTS idx_inst_notif_policy_inst ON institution_notification_policies(institution_id);
CREATE INDEX IF NOT EXISTS idx_notif_catalog_feature ON notification_catalog(feature_code);

INSERT INTO notification_catalog
  (notification_code, notification_name, description, feature_code, default_enabled, default_user_editable, sort_order, is_active)
VALUES
  ('FEE_REMINDER', 'Fee Reminder', 'Fee due and overdue reminders', 'notifications.fee_reminder', TRUE, TRUE, 10, TRUE),
  ('ATTENDANCE_REMINDER', 'Attendance Reminder', 'Attendance marking and summary reminders', 'notifications.attendance_reminder', TRUE, TRUE, 20, TRUE),
  ('EXAM_ALERT', 'Exam Alert', 'Exam schedules and result alerts', 'notifications.exam_alert', TRUE, TRUE, 30, TRUE),
  ('TRANSPORT_ALERT', 'Transport Alert', 'Bus/route delay and safety notifications', 'notifications.transport_alert', TRUE, TRUE, 40, TRUE)
ON CONFLICT (notification_code) DO UPDATE
  SET notification_name = EXCLUDED.notification_name,
      description = EXCLUDED.description,
      feature_code = EXCLUDED.feature_code,
      default_enabled = EXCLUDED.default_enabled,
      default_user_editable = EXCLUDED.default_user_editable,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- Software-level role defaults:
-- Parents must always get fee reminders.
-- Teachers must always get attendance reminders.
INSERT INTO notification_role_policy_defaults
  (notification_code, role_code, policy_mode, default_enabled_override, is_active)
VALUES
  ('FEE_REMINDER', 'PARENT', 'MANDATORY_ON', TRUE, TRUE),
  ('ATTENDANCE_REMINDER', 'TEACHER', 'MANDATORY_ON', TRUE, TRUE)
ON CONFLICT (notification_code, role_code) DO UPDATE
  SET policy_mode = EXCLUDED.policy_mode,
      default_enabled_override = EXCLUDED.default_enabled_override,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- Baseline product feature flags for notification capabilities.
INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
VALUES
  ('notifications.fee_reminder', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('notifications.attendance_reminder', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('notifications.exam_alert', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('notifications.transport_alert', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW())
ON CONFLICT (feature_code, scope_type, scope_ref_id) DO UPDATE
  SET is_enabled = EXCLUDED.is_enabled,
      config_json = EXCLUDED.config_json,
      updated_at = NOW();
