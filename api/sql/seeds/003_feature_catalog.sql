-- 003_feature_catalog.sql
-- Product-level feature defaults. Lower scopes override higher scopes.

INSERT INTO feature_flags (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
VALUES
  ('AUTH_LOGIN_PASSWORD', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('AUTH_LOGIN_OTP', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('INSTITUTION_MANAGEMENT', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('CAMPUS_MANAGEMENT', 'PRODUCT', NULL, TRUE, '{}'::jsonb, NOW(), NOW()),
  ('NOTIFICATIONS', 'PRODUCT', NULL, TRUE, '{"channels":["PUSH","SMS","EMAIL"]}'::jsonb, NOW(), NOW()),
  ('BOT_ASSISTANT', 'PRODUCT', NULL, TRUE, '{"entry":"post_login_attention"}'::jsonb, NOW(), NOW()),
  ('FINANCE_MODULE', 'PRODUCT', NULL, FALSE, '{}'::jsonb, NOW(), NOW()),
  ('HR_PAYROLL_MODULE', 'PRODUCT', NULL, FALSE, '{}'::jsonb, NOW(), NOW())
ON CONFLICT (feature_code, scope_type, scope_ref_id) DO UPDATE
  SET is_enabled = EXCLUDED.is_enabled,
      config_json = EXCLUDED.config_json,
      updated_at = NOW();
