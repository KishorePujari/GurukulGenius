INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('GOVERNANCE','Governance and Compliance','GENERAL','Institutional deadlines and inspections',44) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'GOVERNANCE','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='GOVERNANCE' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('governance.view','View compliance register','GENERAL'),('governance.manage','Manage compliance and evidence','GENERAL')
 ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='GOVERNANCE' AND p.permission_code IN ('governance.view','governance.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL')
 OR (r.role_code='VICE_PRINCIPAL' AND p.permission_code='governance.view'))
 AND p.permission_code IN ('governance.view','governance.manage') ON CONFLICT DO NOTHING;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,sort_order)
VALUES ('GOVERNANCE_DUE','Compliance reminders','Assigned deadlines and renewals','GOVERNANCE',120) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS governance_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('Requirement','Affiliation','Statutory document','Inspection')),
 title text NOT NULL, authority text NOT NULL,
 owner uuid REFERENCES auth_profiles ON DELETE SET NULL,
 due date NOT NULL, state text NOT NULL DEFAULT 'Open' CHECK(state IN ('Open','Submitted','Corrective action','Closed')),
 revision integer NOT NULL DEFAULT 1,
 next_check timestamptz DEFAULT now(), last_notice date, delivery text,
 UNIQUE(institution_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS governance_active ON governance_items(institution_id,coalesce(campus_id::text,''),kind,lower(title),lower(authority)) WHERE state<>'Closed';
CREATE INDEX IF NOT EXISTS governance_calendar ON governance_items(institution_id,campus_id,due,id);
CREATE INDEX IF NOT EXISTS governance_due ON governance_items(next_check) WHERE next_check IS NOT NULL;
CREATE TABLE IF NOT EXISTS governance_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL, campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 item_id uuid NOT NULL, revision integer NOT NULL, action text NOT NULL,
 due date NOT NULL, notes text NOT NULL, owner uuid, actor uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), mime text, encrypted bytea,
 FOREIGN KEY(institution_id,item_id) REFERENCES governance_items(institution_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,item_id,revision)
);
