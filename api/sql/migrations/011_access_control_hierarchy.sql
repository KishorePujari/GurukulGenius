-- 011_access_control_hierarchy.sql
-- Adds software capability catalog + institution-level RBAC overrides
-- + institution-scoped user permission overrides.

CREATE TABLE IF NOT EXISTS product_capabilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_code TEXT UNIQUE NOT NULL,
  feature_name TEXT NOT NULL,
  module_code TEXT NOT NULL DEFAULT 'GENERAL',
  description TEXT,
  allow_institution_override BOOLEAN NOT NULL DEFAULT TRUE,
  default_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_capabilities_active
  ON product_capabilities (is_active, module_code, sort_order, feature_code);

CREATE TABLE IF NOT EXISTS rbac_institution_role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES rbac_permissions(id) ON DELETE CASCADE,
  is_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  reason TEXT,
  created_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_rbac_inst_role_perm_lookup
  ON rbac_institution_role_permissions (institution_id, role_id, permission_id, is_active);

ALTER TABLE auth_account_permission_overrides
  ADD COLUMN IF NOT EXISTS institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE;

-- One effective row per account + institution + permission.
CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_account_perm_override_scope
  ON auth_account_permission_overrides
  (
    account_id,
    COALESCE(institution_id::text, ''),
    permission_id
  );

CREATE INDEX IF NOT EXISTS idx_auth_account_perm_override_scope_lookup
  ON auth_account_permission_overrides (account_id, institution_id, permission_id, valid_from, valid_until);

INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('SMS_INTEGRATION', 'SMS Integration', 'COMMUNICATION', 'Enable SMS provider-based notifications', TRUE, '{}'::jsonb, 10, TRUE, NOW(), NOW()),
  ('WHATSAPP_INTEGRATION', 'WhatsApp Integration', 'COMMUNICATION', 'Enable WhatsApp notifications', TRUE, '{}'::jsonb, 20, TRUE, NOW(), NOW()),
  ('EMAIL_INTEGRATION', 'Email Integration', 'COMMUNICATION', 'Enable email notifications', TRUE, '{}'::jsonb, 30, TRUE, NOW(), NOW()),
  ('PUSH_INTEGRATION', 'Push Integration', 'COMMUNICATION', 'Enable mobile push notifications', TRUE, '{}'::jsonb, 40, TRUE, NOW(), NOW()),
  ('BOT_ASSISTANT', 'GURU Bot Assistant', 'SUPPORT', 'Enable post-login bot assistant', TRUE, '{"entry":"post_login_attention"}'::jsonb, 50, TRUE, NOW(), NOW()),
  ('INSTITUTION_MANAGEMENT', 'Institution Management', 'ADMIN', 'Enable institution profile onboarding and management', FALSE, '{}'::jsonb, 60, TRUE, NOW(), NOW()),
  ('CAMPUS_MANAGEMENT', 'Campus Management', 'ADMIN', 'Enable campus profile management', TRUE, '{}'::jsonb, 70, TRUE, NOW(), NOW()),
  ('ROLE_ACCESS_CONTROL', 'Role Access Control', 'SECURITY', 'Enable role-permission matrix configuration', TRUE, '{}'::jsonb, 80, TRUE, NOW(), NOW()),
  ('USER_ACCESS_OVERRIDES', 'User Access Overrides', 'SECURITY', 'Enable user-level allow/revoke overrides', TRUE, '{}'::jsonb, 90, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
VALUES
  ('SMS_INTEGRATION', 'PRODUCT', NULL, FALSE, '{}'::jsonb, NOW(), NOW()),
  ('WHATSAPP_INTEGRATION', 'PRODUCT', NULL, FALSE, '{}'::jsonb, NOW(), NOW()),
  ('EMAIL_INTEGRATION', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('PUSH_INTEGRATION', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('ROLE_ACCESS_CONTROL', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('USER_ACCESS_OVERRIDES', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW())
ON CONFLICT (feature_code, scope_type, scope_ref_id) DO UPDATE
  SET is_enabled = EXCLUDED.is_enabled,
      config_json = EXCLUDED.config_json,
      updated_at = NOW();
