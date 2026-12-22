CREATE TABLE IF NOT EXISTS executive_targets (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
  metric text NOT NULL CHECK(metric IN ('admissions','passRate','overdue','net')),
  goal bigint NOT NULL CHECK(metric='net' OR goal>=0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(institution_id,year_id,campus_id,metric)
);
INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('dashboard.targets.manage','Configure executive KPI targets','GENERAL') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='EXECUTIVE_DASHBOARD' AND p.permission_code='dashboard.targets.manage' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN')
 AND p.permission_code='dashboard.targets.manage' ON CONFLICT DO NOTHING;
