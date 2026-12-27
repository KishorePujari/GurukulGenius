-- Directory access only. Never reactivate a disabled grant or alter school overrides.
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE r.is_active AND p.is_active AND p.permission_code='hr.view'
  AND (left(r.role_code,8)='COMPANY_' OR r.role_code IN
    ('SUPER_ADMIN','ADMIN','CAMPUS_ADMIN','CHAIRMAN','CHAIRMAN_FOUNDER','PRINCIPAL','HR_ADMIN'))
ON CONFLICT (role_id,permission_id) DO NOTHING;
UPDATE product_capabilities SET feature_name='Employee Registration Settings',
  description='Employee registration fields, document checklist and campus overrides',updated_at=now()
WHERE feature_code='HR_SETTINGS' AND feature_name='HR Settings';
