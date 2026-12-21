INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('INSTITUTION_ONBOARDING','Institution Onboarding','PLATFORM','Provision schools from starter templates',32)
ON CONFLICT (feature_code) DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'INSTITUTION_ONBOARDING','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS (SELECT 1 FROM feature_flags WHERE feature_code='INSTITUTION_ONBOARDING' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('onboarding.manage','Onboard institutions','PLATFORM',true,now(),now())
ON CONFLICT (permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='INSTITUTION_ONBOARDING' AND p.permission_code='onboarding.manage'
ON CONFLICT (capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('COMPANY_CEO','COMPANY_ASSOCIATE') AND r.is_active AND p.permission_code='onboarding.manage'
ON CONFLICT (role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS onboarding_jobs (
  id uuid PRIMARY KEY,
  institution_id uuid UNIQUE NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
  initiated_by uuid NOT NULL REFERENCES auth_accounts,
  template_code text NOT NULL,
  template_version integer NOT NULL DEFAULT 1,
  school_key text NOT NULL UNIQUE,
  admin_name text NOT NULL,
  mobile_digest text NOT NULL,
  invitation_hash text UNIQUE,
  expires_at timestamptz NOT NULL,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS onboarding_history_idx ON onboarding_jobs(created_at DESC,id);
