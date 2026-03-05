-- 046_notifications_reminders_and_sos.sql
-- Adds reminder-rule orchestration and SOS alerts for urgent student pickup/communication.

CREATE TABLE IF NOT EXISTS notification_reminder_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE CASCADE,
  rule_code TEXT NOT NULL,
  rule_name TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('ATTENDANCE_REMINDER', 'ATTENDANCE_OVERDUE', 'PICKUP_REMINDER', 'CUSTOM')),
  trigger_time TIME,
  notify_minutes_before INT NOT NULL DEFAULT 0 CHECK (notify_minutes_before >= 0 AND notify_minutes_before <= 240),
  target_roles TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  target_profile_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[],
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  updated_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_reminder_rules_scope
  ON notification_reminder_rules (institution_id, COALESCE(campus_id::text, ''), rule_code);

CREATE INDEX IF NOT EXISTS idx_notification_reminder_rules_lookup
  ON notification_reminder_rules (institution_id, campus_id, is_enabled, rule_type, rule_code);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  alert_message TEXT NOT NULL,
  pickup_required BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'CLOSED', 'CANCELLED')),
  raised_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  raised_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  resolved_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sos_alerts_lookup
  ON sos_alerts (institution_id, campus_id, status, created_at DESC);

INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('communication.reminder.manage', 'Manage Communication Reminder Rules', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('communication.sos.send', 'Send SOS Alerts', 'NOTIFICATIONS', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

WITH role_perm AS (
  SELECT r.id AS role_id, p.id AS permission_id
  FROM roles r
  JOIN rbac_permissions p ON p.permission_code IN ('communication.reminder.manage', 'communication.sos.send')
  WHERE r.role_code IN (
    'COMPANY_CEO', 'COMPANY_ASSOCIATE',
    'CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN',
    'PRINCIPAL', 'TEACHER', 'FRONT_DESK'
  )
)
INSERT INTO rbac_role_permissions
  (role_id, permission_id, is_active, created_at, updated_at)
SELECT role_id, permission_id, TRUE, NOW(), NOW()
FROM role_perm
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('COMMUNICATION_HOMEWORK', 'Homework Communication', 'COMMUNICATION', 'Teacher homework communication and alerts', TRUE, '{}'::jsonb, 140, TRUE, NOW(), NOW()),
  ('COMMUNICATION_CIRCULAR', 'Circular Communication', 'COMMUNICATION', 'Institution circular announcements', TRUE, '{}'::jsonb, 150, TRUE, NOW(), NOW()),
  ('COMMUNICATION_DIRECT_MESSAGE', 'Direct Messaging', 'COMMUNICATION', 'Direct person-to-person communication', TRUE, '{}'::jsonb, 160, TRUE, NOW(), NOW()),
  ('ATTENDANCE_REMINDER_ENGINE', 'Attendance Reminder Engine', 'COMMUNICATION', 'Time-based reminder automation for attendance', TRUE, '{}'::jsonb, 170, TRUE, NOW(), NOW()),
  ('PARENT_PICKUP_ALERTS', 'Parent Pickup Alerts', 'COMMUNICATION', 'Pickup reminders and urgent pickup flows', TRUE, '{}'::jsonb, 180, TRUE, NOW(), NOW()),
  ('SOS_ALERTS', 'SOS Alerts', 'COMMUNICATION', 'Urgent SOS notifications for student pickup/safety events', TRUE, '{}'::jsonb, 190, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

UPDATE feature_flags
SET is_enabled = CASE feature_code
  WHEN 'ATTENDANCE_REMINDER_ENGINE' THEN TRUE
  WHEN 'PARENT_PICKUP_ALERTS' THEN TRUE
  WHEN 'SOS_ALERTS' THEN TRUE
  WHEN 'COMMUNICATION_HOMEWORK' THEN TRUE
  WHEN 'COMMUNICATION_CIRCULAR' THEN TRUE
  WHEN 'COMMUNICATION_DIRECT_MESSAGE' THEN TRUE
  ELSE is_enabled
END,
config_json = CASE feature_code
  WHEN 'ATTENDANCE_REMINDER_ENGINE' THEN '{"defaultReminderMinutes":10}'::jsonb
  ELSE '{}'::jsonb
END,
updated_at = NOW()
WHERE scope_type = 'PRODUCT'
  AND scope_ref_id IS NULL
  AND feature_code IN (
    'COMMUNICATION_HOMEWORK',
    'COMMUNICATION_CIRCULAR',
    'COMMUNICATION_DIRECT_MESSAGE',
    'ATTENDANCE_REMINDER_ENGINE',
    'PARENT_PICKUP_ALERTS',
    'SOS_ALERTS'
  );

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT
  s.feature_code,
  'PRODUCT',
  NULL,
  TRUE,
  CASE WHEN s.feature_code = 'ATTENDANCE_REMINDER_ENGINE' THEN '{"defaultReminderMinutes":10}'::jsonb ELSE '{}'::jsonb END,
  NOW(),
  NOW()
FROM (
  VALUES
    ('COMMUNICATION_HOMEWORK'),
    ('COMMUNICATION_CIRCULAR'),
    ('COMMUNICATION_DIRECT_MESSAGE'),
    ('ATTENDANCE_REMINDER_ENGINE'),
    ('PARENT_PICKUP_ALERTS'),
    ('SOS_ALERTS')
) AS s(feature_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = s.feature_code
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);

INSERT INTO notification_catalog
  (notification_code, notification_name, description, feature_code, default_enabled, default_user_editable, sort_order, is_active)
VALUES
  ('ATTENDANCE_REMINDER', 'Attendance Reminder', 'Reminder before attendance cutoff time', 'ATTENDANCE_REMINDER_ENGINE', TRUE, TRUE, 90, TRUE),
  ('ATTENDANCE_OVERDUE', 'Attendance Overdue', 'Attendance not submitted in time', 'ATTENDANCE_REMINDER_ENGINE', TRUE, FALSE, 91, TRUE),
  ('PARENT_PICKUP_REMINDER', 'Parent Pickup Reminder', 'Alert for parent pickup timeline', 'PARENT_PICKUP_ALERTS', TRUE, TRUE, 92, TRUE),
  ('SOS_ALERT', 'SOS Alert', 'Urgent student pickup/safety SOS alert', 'SOS_ALERTS', TRUE, FALSE, 93, TRUE)
ON CONFLICT (notification_code) DO UPDATE
  SET notification_name = EXCLUDED.notification_name,
      description = EXCLUDED.description,
      feature_code = EXCLUDED.feature_code,
      default_enabled = EXCLUDED.default_enabled,
      default_user_editable = EXCLUDED.default_user_editable,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

UPDATE notification_catalog
SET feature_code = CASE notification_code
  WHEN 'HOMEWORK_POSTED' THEN 'COMMUNICATION_HOMEWORK'
  WHEN 'CIRCULAR_POSTED' THEN 'COMMUNICATION_CIRCULAR'
  WHEN 'DIRECT_MESSAGE' THEN 'COMMUNICATION_DIRECT_MESSAGE'
  ELSE feature_code
END,
updated_at = NOW()
WHERE notification_code IN ('HOMEWORK_POSTED', 'CIRCULAR_POSTED', 'DIRECT_MESSAGE');

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('COMMUNICATION_HOMEWORK', 'communication.view'),
    ('COMMUNICATION_HOMEWORK', 'communication.send'),
    ('COMMUNICATION_CIRCULAR', 'communication.view'),
    ('COMMUNICATION_CIRCULAR', 'communication.send'),
    ('COMMUNICATION_DIRECT_MESSAGE', 'communication.view'),
    ('COMMUNICATION_DIRECT_MESSAGE', 'communication.send'),
    ('ATTENDANCE_REMINDER_ENGINE', 'communication.reminder.manage'),
    ('PARENT_PICKUP_ALERTS', 'communication.reminder.manage'),
    ('SOS_ALERTS', 'communication.sos.send')
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id, p.id, TRUE, NOW(), NOW()
FROM wanted_map wm
JOIN product_capabilities c
  ON c.feature_code = wm.feature_code
 AND c.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = wm.permission_code
 AND p.is_active = TRUE
ON CONFLICT (capability_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();
