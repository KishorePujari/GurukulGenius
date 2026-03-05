-- 045_communication_inbox_and_delivery.sql
-- Communication threads/messages with inbox and delivery queue foundation.

CREATE TABLE IF NOT EXISTS communication_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  thread_type TEXT NOT NULL CHECK (thread_type IN ('ANNOUNCEMENT', 'HOMEWORK', 'CIRCULAR', 'DIRECT', 'SYSTEM')),
  target_scope TEXT NOT NULL CHECK (target_scope IN ('ROLE', 'PROFILE', 'MIXED')),
  target_roles TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  title TEXT NOT NULL,
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_communication_threads_lookup
  ON communication_threads (institution_id, campus_id, thread_type, created_at DESC);

CREATE TABLE IF NOT EXISTS communication_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES communication_threads(id) ON DELETE CASCADE,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  sender_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  sender_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('TEXT', 'HOMEWORK', 'CIRCULAR', 'SYSTEM')),
  title TEXT,
  body TEXT NOT NULL,
  attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_communication_messages_thread
  ON communication_messages (thread_id, created_at DESC);

CREATE TABLE IF NOT EXISTS communication_thread_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES communication_threads(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  role_code TEXT,
  is_sender BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (thread_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_communication_participants_profile
  ON communication_thread_participants (profile_id, is_active, joined_at DESC);

CREATE TABLE IF NOT EXISTS communication_inbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  thread_id UUID NOT NULL REFERENCES communication_threads(id) ON DELETE CASCADE,
  last_message_id UUID REFERENCES communication_messages(id) ON DELETE SET NULL,
  unread_count INT NOT NULL DEFAULT 0,
  is_unread BOOLEAN NOT NULL DEFAULT TRUE,
  is_muted BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  last_read_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, thread_id)
);

CREATE INDEX IF NOT EXISTS idx_communication_inbox_profile
  ON communication_inbox (profile_id, is_archived, is_unread, updated_at DESC);

CREATE TABLE IF NOT EXISTS notification_device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('ANDROID', 'IOS', 'WEB')),
  token TEXT NOT NULL,
  app_version TEXT,
  device_meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, platform, token)
);

CREATE INDEX IF NOT EXISTS idx_notification_device_tokens_active
  ON notification_device_tokens (institution_id, profile_id, platform, is_active, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS notification_delivery_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  thread_id UUID REFERENCES communication_threads(id) ON DELETE CASCADE,
  message_id UUID REFERENCES communication_messages(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('IN_APP', 'PUSH', 'EMAIL', 'SMS', 'WHATSAPP')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
  attempt_count INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  last_error TEXT,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_queue_worker
  ON notification_delivery_queue (status, channel, next_attempt_at ASC, created_at ASC);

-- Add communication permissions if not present.
INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('communication.view', 'View Communication Inbox', 'NOTIFICATIONS', TRUE, NOW(), NOW()),
  ('communication.send', 'Send Communication Messages', 'NOTIFICATIONS', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
  SET permission_name = EXCLUDED.permission_name,
      module_code = EXCLUDED.module_code,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

-- Default role mappings for communication.
WITH role_perm AS (
  SELECT r.id AS role_id, p.id AS permission_id
  FROM roles r
  JOIN rbac_permissions p ON p.permission_code IN ('communication.view', 'communication.send')
  WHERE r.role_code IN (
    'COMPANY_CEO', 'COMPANY_ASSOCIATE', 'CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN',
    'PRINCIPAL', 'TEACHER', 'PARENT', 'STUDENT', 'FRONT_DESK'
  )
)
INSERT INTO rbac_role_permissions
  (role_id, permission_id, is_active, created_at, updated_at)
SELECT role_id, permission_id, TRUE, NOW(), NOW()
FROM role_perm
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

-- Add notification catalog entries for communication.
INSERT INTO notification_catalog
  (notification_code, notification_name, description, feature_code, default_enabled, default_user_editable, sort_order, is_active)
VALUES
  ('HOMEWORK_POSTED', 'Homework Posted', 'Homework updates from teachers', 'communication.homework', TRUE, TRUE, 60, TRUE),
  ('CIRCULAR_POSTED', 'Circular Posted', 'Institution circular announcements', 'communication.circular', TRUE, TRUE, 70, TRUE),
  ('DIRECT_MESSAGE', 'Direct Message', 'Direct communication between users', 'communication.direct_message', TRUE, TRUE, 80, TRUE)
ON CONFLICT (notification_code) DO UPDATE
  SET notification_name = EXCLUDED.notification_name,
      description = EXCLUDED.description,
      feature_code = EXCLUDED.feature_code,
      default_enabled = EXCLUDED.default_enabled,
      default_user_editable = EXCLUDED.default_user_editable,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

UPDATE feature_flags
SET is_enabled = TRUE,
    config_json = '{}'::jsonb,
    updated_at = NOW()
WHERE scope_type = 'PRODUCT'
  AND scope_ref_id IS NULL
  AND feature_code IN ('communication.homework', 'communication.circular', 'communication.direct_message');

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT s.feature_code, 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()
FROM (
  VALUES
    ('communication.homework'),
    ('communication.circular'),
    ('communication.direct_message')
) AS s(feature_code)
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = s.feature_code
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);
