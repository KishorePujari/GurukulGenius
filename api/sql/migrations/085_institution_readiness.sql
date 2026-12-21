-- Existing tenants (including demo seeds) retain their access. Both creation APIs
-- explicitly start new schools in a setup state.
ALTER TABLE institutions
  ADD COLUMN IF NOT EXISTS launch_state text NOT NULL DEFAULT 'LIVE'
    CHECK (launch_state IN ('DRAFT','ONBOARDING','LIVE','SUSPENDED','ARCHIVED')),
  ADD COLUMN IF NOT EXISTS launch_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS features_reviewed_at timestamptz;

INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('onboarding.lifecycle.manage','Manage institution lifecycle','PLATFORM',true,now(),now())
ON CONFLICT (permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='INSTITUTION_ONBOARDING' AND p.permission_code='onboarding.lifecycle.manage'
ON CONFLICT (capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code='COMPANY_CEO' AND r.is_active AND p.permission_code='onboarding.lifecycle.manage'
ON CONFLICT (role_id,permission_id) DO NOTHING;
