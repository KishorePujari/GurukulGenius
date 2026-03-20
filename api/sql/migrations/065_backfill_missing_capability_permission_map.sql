-- 065_backfill_missing_capability_permission_map.sql
-- Backfills capability_permission_map rows for active capabilities that currently have no mapping.
-- Uses least-privilege defaults (primarily *.view permissions) to avoid accidental privilege escalation.

BEGIN;

WITH capability_permission_seed(feature_code_upper, permission_code) AS (
  VALUES
    ('AUTH_LOGIN_OTP', 'users.view'),
    ('AUTH_LOGIN_PASSWORD', 'users.view'),
    ('COMMUNICATION.CIRCULAR', 'communication.view'),
    ('COMMUNICATION.DIRECT_MESSAGE', 'communication.view'),
    ('COMMUNICATION.HOMEWORK', 'communication.view'),
    ('FINANCE_MODULE', 'fees.view'),
    ('HR_PAYROLL_MODULE', 'hr.view'),
    ('NOTIFICATIONS', 'notifications.view'),
    ('NOTIFICATIONS.ATTENDANCE_REMINDER', 'notifications.view'),
    ('NOTIFICATIONS.EXAM_ALERT', 'notifications.view'),
    ('NOTIFICATIONS.FEE_REMINDER', 'notifications.view'),
    ('NOTIFICATIONS.TRANSPORT_ALERT', 'notifications.view')
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id, p.id, TRUE, NOW(), NOW()
FROM capability_permission_seed s
JOIN product_capabilities c
  ON UPPER(c.feature_code) = s.feature_code_upper
  AND c.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = s.permission_code
ON CONFLICT (capability_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

COMMIT;
