-- 047_notifications_core_templates_and_reports.sql
-- Complete communication/alerts core schema aligned with API/reporting needs.

CREATE TABLE IF NOT EXISTS notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE CASCADE,
  template_code TEXT NOT NULL,
  template_name TEXT NOT NULL,
  module_code TEXT NOT NULL DEFAULT 'GENERAL',
  event_code TEXT,
  language_code TEXT NOT NULL DEFAULT 'en-IN',
  channel_type TEXT NOT NULL CHECK (channel_type IN ('IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR')),
  subject_template TEXT,
  body_template TEXT NOT NULL,
  variables_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  render_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  updated_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_templates_scope
  ON notification_templates (COALESCE(institution_id::text, ''), COALESCE(campus_id::text, ''), template_code, language_code, channel_type);

CREATE INDEX IF NOT EXISTS idx_notification_templates_lookup
  ON notification_templates (institution_id, campus_id, is_active, module_code, template_code, channel_type);

CREATE TABLE IF NOT EXISTS recipient_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR')),
  notification_code TEXT,
  is_opted_in BOOLEAN NOT NULL DEFAULT TRUE,
  preferred_order INT NOT NULL DEFAULT 50,
  dnd_start TIME,
  dnd_end TIME,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  updated_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_recipient_preferences_scope
  ON recipient_preferences (institution_id, profile_id, channel_type, COALESCE(notification_code, ''));

CREATE INDEX IF NOT EXISTS idx_recipient_preferences_lookup
  ON recipient_preferences (institution_id, profile_id, channel_type, notification_code, is_opted_in);

CREATE TABLE IF NOT EXISTS broadcast_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE CASCADE,
  job_code TEXT,
  title TEXT NOT NULL,
  message_body TEXT NOT NULL,
  template_id UUID REFERENCES notification_templates(id) ON DELETE SET NULL,
  deep_link TEXT,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  channels_json JSONB NOT NULL DEFAULT '["IN_APP"]'::jsonb,
  target_filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  schedule_at TIMESTAMPTZ,
  recurrence_rule TEXT,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED')),
  total_recipients INT NOT NULL DEFAULT 0,
  success_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  updated_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_broadcast_jobs_lookup
  ON broadcast_jobs (institution_id, campus_id, status, schedule_at, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE CASCADE,
  broadcast_job_id UUID REFERENCES broadcast_jobs(id) ON DELETE SET NULL,
  template_id UUID REFERENCES notification_templates(id) ON DELETE SET NULL,
  profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  notification_code TEXT,
  title TEXT NOT NULL,
  message_body TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  deep_link TEXT,
  channels_json JSONB NOT NULL DEFAULT '["IN_APP"]'::jsonb,
  current_channel TEXT,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'PENDING', 'SENT', 'DELIVERED', 'FAILED', 'ACK_PENDING', 'ACKED', 'CANCELLED', 'SKIPPED')),
  fallback_step INT NOT NULL DEFAULT 0,
  max_fallback_steps INT NOT NULL DEFAULT 5,
  scheduled_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  acked_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  error_message TEXT,
  retry_count INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  requires_ack BOOLEAN NOT NULL DEFAULT FALSE,
  is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  updated_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_processing
  ON notifications (status, scheduled_at, next_retry_at, created_at);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient
  ON notifications (institution_id, profile_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_job
  ON notifications (broadcast_job_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS acknowledgements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  ack_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (ack_status IN ('PENDING', 'ACKED', 'REJECTED')),
  acked_at TIMESTAMPTZ,
  ack_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (notification_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_acknowledgements_lookup
  ON acknowledgements (institution_id, profile_id, ack_status, acked_at DESC);

CREATE TABLE IF NOT EXISTS channel_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR')),
  provider_code TEXT,
  provider_message_id TEXT,
  attempt_no INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'CALLBACK_RECEIVED')),
  error_code TEXT,
  error_message TEXT,
  callback_payload JSONB,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_channel_delivery_logs_lookup
  ON channel_delivery_logs (notification_id, channel_type, attempt_no DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  notification_id UUID REFERENCES notifications(id) ON DELETE SET NULL,
  broadcast_job_id UUID REFERENCES broadcast_jobs(id) ON DELETE SET NULL,
  actor_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  actor_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  action_code TEXT NOT NULL,
  action_status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (action_status IN ('SUCCESS', 'FAILURE', 'DENIED', 'SKIPPED')),
  reason TEXT,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_audit_lookup
  ON notification_audit (institution_id, action_code, created_at DESC);

INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('notifications.send', 'Send Notifications', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.broadcast', 'Broadcast Notifications', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.reports.view', 'View Notification Reports', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.templates.manage', 'Manage Notification Templates', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.preferences.manage', 'Manage Notification Recipient Preferences', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('notifications.ack.manage', 'Manage Notification Acknowledgements', 'NOTIFICATIONS', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

WITH role_perm AS (
  SELECT r.id AS role_id, p.id AS permission_id
  FROM roles r
  JOIN rbac_permissions p ON p.permission_code IN (
    'notifications.send', 'notifications.broadcast', 'notifications.reports.view',
    'notifications.templates.manage', 'notifications.preferences.manage', 'notifications.ack.manage'
  )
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

-- Sample reusable templates (system scope)
INSERT INTO notification_templates
  (institution_id, campus_id, template_code, template_name, module_code, event_code, language_code, channel_type, subject_template, body_template, variables_json, render_config_json, is_system, is_active, created_at, updated_at)
VALUES
  (NULL, NULL, 'FEE_REMINDER_V1', 'Fee Reminder', 'FEES', 'FEE_DUE', 'en-IN', 'SMS', NULL, 'Dear {{student_name}} parent, fee of Rs {{due_amount}} is due by {{due_date}}. - {{institution_name}}', '["student_name","due_amount","due_date","institution_name"]'::jsonb, '{}'::jsonb, TRUE, TRUE, NOW(), NOW()),
  (NULL, NULL, 'ATTENDANCE_ALERT_V1', 'Attendance Alert', 'ATTENDANCE', 'ABSENT_ALERT', 'en-IN', 'PUSH', 'Attendance Alert', '{{student_name}} marked absent on {{date}}. Please contact class teacher if needed.', '["student_name","date"]'::jsonb, '{"deepLink":"/attendance"}'::jsonb, TRUE, TRUE, NOW(), NOW()),
  (NULL, NULL, 'HOMEWORK_POSTED_V1', 'Homework Posted', 'ACADEMICS', 'HOMEWORK_POSTED', 'en-IN', 'IN_APP', 'Homework Posted', '{{subject}} homework posted for {{class_section}}. Due: {{due_date}}', '["subject","class_section","due_date"]'::jsonb, '{"deepLink":"/homework"}'::jsonb, TRUE, TRUE, NOW(), NOW()),
  (NULL, NULL, 'CIRCULAR_ACK_V1', 'Circular With Acknowledgement', 'COMMUNICATION', 'CIRCULAR', 'en-IN', 'IN_APP', 'New Circular', '{{circular_title}}. Please acknowledge after reading.', '["circular_title"]'::jsonb, '{"requiresAck":true}'::jsonb, TRUE, TRUE, NOW(), NOW())
ON CONFLICT DO NOTHING;
