-- Retain catalogue lookup for existing editors without overriding explicit denials.
INSERT INTO rbac_role_permissions(role_id, permission_id, is_active, created_at, updated_at)
SELECT r.id, v.id, true, now(), now()
FROM roles r
JOIN rbac_role_permissions g ON g.role_id=r.id AND g.is_active
JOIN rbac_permissions m ON m.id=g.permission_id AND m.permission_code='masters.manage'
JOIN rbac_permissions v ON v.permission_code='masters.view' AND v.is_active
WHERE r.role_code='CAMPUS_ADMIN'
ON CONFLICT (role_id,permission_id) DO NOTHING;

UPDATE rbac_role_permissions g SET is_active=false, updated_at=now()
FROM roles r, rbac_permissions p
WHERE g.role_id=r.id AND g.permission_id=p.id AND r.role_code='CAMPUS_ADMIN'
  AND g.is_active AND p.permission_code IN (
    'masters.manage','campus.manage','institution.manage','notifications.policy.institution.manage',
    'access_control.manage','rbac.manage','functionality.override','class_roles.institution.manage',
    'courses.manage','subjects.manage','fees.plan.manage'
  );
