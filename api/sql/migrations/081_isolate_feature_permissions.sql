-- The migration runner owns the transaction. Never rewrite grants or overrides.
-- Give channel switches distinct, initially unassigned permissions. Managing
-- platform settings must remain possible when a channel is switched off.
INSERT INTO rbac_permissions (permission_code, permission_name, module_code, is_active, created_at, updated_at)
SELECT 'integration.' || lower(split_part(feature_code, '_', 1)) || '.manage',
       'Manage ' || feature_code, 'COMMUNICATION', true, now(), now()
FROM product_capabilities
WHERE feature_code IN ('SMS_INTEGRATION','WHATSAPP_INTEGRATION','PUSH_INTEGRATION','EMAIL_INTEGRATION')
ON CONFLICT (permission_code) DO NOTHING;

WITH targets(feature_code, permission_code) AS (
  VALUES ('DASHBOARD','dashboard.view'),
         ('ROLE_ACCESS_CONTROL','capability.software.manage'),
         ('ROLE_ACCESS_CONTROL','feature_flags.manage'),
         ('NOTIFICATIONS_CENTER','notifications.policy.software.manage'),
         ('SMS_INTEGRATION','integration.sms.manage'),
         ('EMAIL_INTEGRATION','integration.email.manage'),
         ('PUSH_INTEGRATION','integration.push.manage'),
         ('WHATSAPP_INTEGRATION','integration.whatsapp.manage')
)
INSERT INTO capability_permission_map (capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now()
FROM targets t
JOIN product_capabilities c ON c.feature_code=t.feature_code AND c.is_active
JOIN rbac_permissions p ON p.permission_code=t.permission_code AND p.is_active
ON CONFLICT (capability_id,permission_id) DO UPDATE
SET is_active=true, updated_at=now() WHERE NOT capability_permission_map.is_active;

-- Remove only the known bootstrapped associations, keeping history.
UPDATE capability_permission_map m SET is_active=false, updated_at=now()
FROM product_capabilities c, rbac_permissions p
WHERE m.capability_id=c.id AND m.permission_id=p.id AND m.is_active
AND (
  (c.feature_code IN ('SMS_INTEGRATION','WHATSAPP_INTEGRATION','PUSH_INTEGRATION','EMAIL_INTEGRATION')
    AND p.permission_code IN ('feature_flags.manage','capability.software.manage','notifications.policy.software.manage'))
  OR (c.feature_code='BOT_ASSISTANT'
    AND p.permission_code IN ('feature_flags.manage','capability.software.manage','dashboard.view'))
  OR (c.feature_code IN ('ATTENDANCE_REMINDER_ENGINE','COMMUNICATION_CENTER','COMMUNICATION_CIRCULAR',
      'COMMUNICATION_DIRECT_MESSAGE','SOS_ALERTS','PARENT_PICKUP_ALERTS','DIGITAL_NOTICE_BOARD')
    AND p.permission_code IN ('circular.view','circular.manage','circular.create','circular.analytics',
      'circular.publish','circular.acknowledge','circular.response','circular.remind'))
  OR (c.feature_code IN ('ATTENDANCE_REMINDER_ENGINE','COMMUNICATION_CENTER','COMMUNICATION_CIRCULAR',
      'COMMUNICATION_DIRECT_MESSAGE','SOS_ALERTS','PARENT_PICKUP_ALERTS','CIRCULARS')
    AND p.permission_code IN ('notice.view','notice.manage','notice.create','notice.analytics',
      'notice.publish','notice.acknowledge'))
);
