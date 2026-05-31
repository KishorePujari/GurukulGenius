-- 077_normalize_channel_integration_capability_mappings.sql
-- Messaging channel integrations should only gate channel/admin capability controls.
-- They must not revoke Circulars/Notice permissions when a channel is disabled.

BEGIN;

WITH target_capabilities(feature_code) AS (
  VALUES
    ('SMS_INTEGRATION'),
    ('WHATSAPP_INTEGRATION'),
    ('EMAIL_INTEGRATION'),
    ('PUSH_INTEGRATION')
),
wanted_map(feature_code, permission_code) AS (
  VALUES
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
    ('PUSH_INTEGRATION', 'notifications.policy.software.manage')
),
resolved_keep AS (
  SELECT c.id AS capability_id, p.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities c
    ON c.feature_code = wm.feature_code
   AND c.is_active = TRUE
  JOIN rbac_permissions p
    ON p.permission_code = wm.permission_code
   AND p.is_active = TRUE
)
UPDATE capability_permission_map m
SET is_active = TRUE,
    updated_at = NOW()
FROM resolved_keep rk
WHERE m.capability_id = rk.capability_id
  AND m.permission_id = rk.permission_id;

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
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
    ('PUSH_INTEGRATION', 'notifications.policy.software.manage')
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
WHERE NOT EXISTS (
  SELECT 1
  FROM capability_permission_map m
  WHERE m.capability_id = c.id
    AND m.permission_id = p.id
);

WITH target_capabilities(feature_code) AS (
  VALUES
    ('SMS_INTEGRATION'),
    ('WHATSAPP_INTEGRATION'),
    ('EMAIL_INTEGRATION'),
    ('PUSH_INTEGRATION')
),
keep_rows AS (
  SELECT c.id AS capability_id, p.id AS permission_id
  FROM target_capabilities tc
  JOIN product_capabilities c
    ON c.feature_code = tc.feature_code
   AND c.is_active = TRUE
  JOIN capability_permission_map m
    ON m.capability_id = c.id
   AND m.is_active = TRUE
  JOIN rbac_permissions p
    ON p.id = m.permission_id
   AND p.is_active = TRUE
  WHERE p.permission_code IN (
    'feature_flags.manage',
    'capability.software.manage',
    'notifications.policy.software.manage'
  )
)
DELETE FROM capability_permission_map m
USING product_capabilities c
WHERE m.capability_id = c.id
  AND c.feature_code IN ('SMS_INTEGRATION', 'WHATSAPP_INTEGRATION', 'EMAIL_INTEGRATION', 'PUSH_INTEGRATION')
  AND m.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1
    FROM keep_rows kr
    WHERE kr.capability_id = m.capability_id
      AND kr.permission_id = m.permission_id
  );

COMMIT;
