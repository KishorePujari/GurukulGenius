-- Grant through the normal RBAC tables so capability gates and overrides still apply.
CREATE OR REPLACE FUNCTION grant_company_ceo_permission()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO rbac_role_permissions (role_id, permission_id, is_active)
  SELECT id, NEW.id, TRUE FROM roles
  WHERE role_code = 'COMPANY_CEO' AND role_scope = 'COMPANY'
  ON CONFLICT (role_id, permission_id) DO UPDATE
    SET is_active = TRUE, updated_at = NOW()
    WHERE NOT rbac_role_permissions.is_active;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS company_ceo_permission_default ON rbac_permissions;
CREATE TRIGGER company_ceo_permission_default
AFTER INSERT OR UPDATE OF is_active ON rbac_permissions
FOR EACH ROW WHEN (NEW.is_active)
EXECUTE FUNCTION grant_company_ceo_permission();

INSERT INTO rbac_role_permissions (role_id, permission_id, is_active)
SELECT r.id, p.id, TRUE
FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code = 'COMPANY_CEO' AND r.role_scope = 'COMPANY' AND p.is_active
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE, updated_at = NOW()
  WHERE NOT rbac_role_permissions.is_active;
