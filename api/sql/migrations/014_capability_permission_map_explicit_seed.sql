-- 014_capability_permission_map_explicit_seed.sql
-- Explicit capability -> permission mapping so UI traceability works even when module codes differ.

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    -- Institution / campus management
    ('INSTITUTION_MANAGEMENT', 'institution.read'),
    ('INSTITUTION_MANAGEMENT', 'institution.manage'),
    ('CAMPUS_MANAGEMENT', 'campus.read'),
    ('CAMPUS_MANAGEMENT', 'campus.manage'),

    -- Access control stack
    ('ROLE_ACCESS_CONTROL', 'access_control.manage'),
    ('ROLE_ACCESS_CONTROL', 'rbac.manage'),
    ('USER_ACCESS_OVERRIDES', 'access_control.manage'),
    ('USER_ACCESS_OVERRIDES', 'functionality.override'),

    -- Software capabilities / communication
    ('SMS_INTEGRATION', 'feature_flags.manage'),
    ('SMS_INTEGRATION', 'capability.software.manage'),
    ('SMS_INTEGRATION', 'notifications.policy.software.manage'),
    ('WHATSAPP_INTEGRATION', 'feature_flags.manage'),
    ('WHATSAPP_INTEGRATION', 'capability.software.manage'),
    ('WHATSAPP_INTEGRATION', 'notifications.policy.software.manage'),
    ('EMAIL_INTEGRATION', 'feature_flags.manage'),
    ('EMAIL_INTEGRATION', 'capability.software.manage'),
    ('EMAIL_INTEGRATION', 'notifications.policy.software.manage'),
    ('PUSH_INTEGRATION', 'feature_flags.manage'),
    ('PUSH_INTEGRATION', 'capability.software.manage'),
    ('PUSH_INTEGRATION', 'notifications.policy.software.manage'),
    ('BOT_ASSISTANT', 'feature_flags.manage'),
    ('BOT_ASSISTANT', 'capability.software.manage'),
    ('BOT_ASSISTANT', 'dashboard.view')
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

