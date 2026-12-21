-- Transaction owned by the migration runner. No role or account grants.
INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override,
   default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('EXAMS_MANAGEMENT', 'Exams', 'EXAMS', 'Exam management and results', true, '{}', 210, true, now(), now()),
  ('LIBRARY_MANAGEMENT', 'Library', 'LIBRARY', 'Library catalog and circulation', true, '{}', 211, true, now(), now())
ON CONFLICT (feature_code) DO NOTHING;

INSERT INTO feature_flags (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT c.feature_code, 'PRODUCT', NULL, false, '{}', now(), now()
FROM product_capabilities c
WHERE c.feature_code IN ('EXAMS_MANAGEMENT','LIBRARY_MANAGEMENT')
  AND NOT EXISTS (SELECT 1 FROM feature_flags f WHERE f.feature_code=c.feature_code AND f.scope_type='PRODUCT');

-- The older backfill used unrelated read permissions as placeholders.
CREATE TEMP VIEW bindings_082 (feature, permission) AS VALUES
  ('EXAMS_MANAGEMENT','exams.view'), ('EXAMS_MANAGEMENT','exams.manage'),
  ('LIBRARY_MANAGEMENT','library.view'), ('LIBRARY_MANAGEMENT','library.manage'),
  ('FINANCE_MODULE','finance.view'), ('HR_PAYROLL_MODULE','hr.payroll.view'),
  ('AUTH_LOGIN_OTP','auth.otp.manage'), ('AUTH_LOGIN_PASSWORD','auth.password.manage'),
  ('NOTIFICATIONS.ATTENDANCE_REMINDER','notifications.attendance_reminder.manage'),
  ('NOTIFICATIONS.EXAM_ALERT','notifications.exam_alert.manage'),
  ('NOTIFICATIONS.FEE_REMINDER','notifications.fee_reminder.manage'),
  ('NOTIFICATIONS.TRANSPORT_ALERT','notifications.transport_alert.manage');

INSERT INTO rbac_permissions (permission_code, permission_name, module_code, is_active, created_at, updated_at)
SELECT b.permission, c.feature_name || ' - ' || split_part(b.permission,'.',-1), c.module_code, true, now(), now()
FROM bindings_082 b JOIN product_capabilities c ON upper(c.feature_code)=b.feature
ON CONFLICT (permission_code) DO NOTHING;

INSERT INTO capability_permission_map (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id,p.id,true,now(),now()
FROM bindings_082 b JOIN product_capabilities c ON upper(c.feature_code)=b.feature AND c.is_active
JOIN rbac_permissions p ON p.permission_code=b.permission AND p.is_active
ON CONFLICT (capability_id,permission_id) DO NOTHING;

UPDATE capability_permission_map m SET is_active=false, updated_at=now()
FROM product_capabilities c, rbac_permissions p
WHERE m.capability_id=c.id AND m.permission_id=p.id AND m.is_active AND (
  (c.feature_code='HOMEWORK' AND p.permission_code IN ('academics.view','academics.manage'))
  OR (c.feature_code='FINANCE_MODULE' AND p.permission_code='fees.view')
  OR (c.feature_code='HR_PAYROLL_MODULE' AND p.permission_code='hr.view')
  OR (c.feature_code IN ('AUTH_LOGIN_OTP','AUTH_LOGIN_PASSWORD') AND p.permission_code='users.view')
  OR (upper(c.feature_code) IN (SELECT feature FROM bindings_082 WHERE feature LIKE 'NOTIFICATIONS.%')
      AND p.permission_code IN ('communication.view','communication.send','communication.sos.send',
        'communication.reminder.manage','notifications.view','notifications.manage','notifications.send',
        'notifications.ack.manage','notifications.broadcast','notifications.policy.institution.manage',
        'notifications.policy.software.manage','notifications.preferences.manage','notifications.reports.view',
        'notifications.templates.manage','notifications.user.manage'))
);
DROP VIEW pg_temp.bindings_082;
