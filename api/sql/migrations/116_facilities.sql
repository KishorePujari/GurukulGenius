INSERT INTO roles(role_code,role_name,role_scope) VALUES ('TECHNICIAN','Facilities Technician','CAMPUS') ON CONFLICT DO NOTHING;
INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('FACILITIES','Facilities Management','STORE','Repairs, scheduled maintenance and service contracts',77) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'FACILITIES','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='FACILITIES' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('facilities.view','Report maintenance and work on assignments','STORE'),
 ('facilities.manage','Manage facilities and service contracts','STORE') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FACILITIES' AND p.permission_code IN ('facilities.view','facilities.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('facilities.view','facilities.manage') AND
 (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','STORE_MANAGER') OR
 (p.permission_code='facilities.view' AND r.role_scope IN ('CAMPUS','INSTITUTION')
   AND r.role_code NOT IN ('PARENT','STUDENT','VENDOR'))) ON CONFLICT DO NOTHING;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
VALUES ('FACILITIES_UPDATE','Facilities','Work assignments, maintenance and contract reminders','FACILITIES')
ON CONFLICT DO NOTHING;

CREATE TABLE facility_contracts(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 id uuid NOT NULL DEFAULT gen_random_uuid(),reference text NOT NULL,vendor text NOT NULL,coverage text NOT NULL,
 starts date NOT NULL,expires date NOT NULL CHECK(expires>=starts),amount bigint NOT NULL CHECK(amount>=0),
 creator uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,id),UNIQUE(institution_id,campus_id,reference)
);
CREATE INDEX facility_expiry ON facility_contracts(expires,institution_id,campus_id);
CREATE TABLE facility_plans(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 id uuid NOT NULL DEFAULT gen_random_uuid(),title text NOT NULL,location text NOT NULL,tag text,contract_id uuid,
 due date NOT NULL,frequency int NOT NULL CHECK(frequency BETWEEN 1 AND 120),active boolean NOT NULL DEFAULT true,
 technician uuid NOT NULL REFERENCES auth_profiles,creator uuid NOT NULL REFERENCES auth_profiles,
 PRIMARY KEY(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,tag) REFERENCES asset_register,
 FOREIGN KEY(institution_id,campus_id,contract_id) REFERENCES facility_contracts
);
CREATE INDEX facility_due ON facility_plans(due,institution_id,campus_id) WHERE active;
CREATE UNIQUE INDEX facility_asset_plan ON facility_plans(institution_id,campus_id,tag) WHERE active AND tag IS NOT NULL;
CREATE TABLE facility_orders(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 id uuid NOT NULL DEFAULT gen_random_uuid(),number bigint GENERATED ALWAYS AS IDENTITY,
 title text NOT NULL,location text NOT NULL,details text NOT NULL,priority text NOT NULL,
 creator uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 technician uuid REFERENCES auth_profiles,manager uuid REFERENCES auth_profiles,due date,plan_id uuid,contract_id uuid,
 state text NOT NULL DEFAULT 'Reported' CHECK(state IN ('Reported','Assigned','In progress','Completed','Closed','Cancelled')),
 version int NOT NULL DEFAULT 1,bill_id uuid UNIQUE,
 PRIMARY KEY(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,plan_id) REFERENCES facility_plans,
 FOREIGN KEY(institution_id,campus_id,contract_id) REFERENCES facility_contracts,
 FOREIGN KEY(institution_id,campus_id,bill_id) REFERENCES expense_bills(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX facility_active_order ON facility_orders(institution_id,campus_id,plan_id)
 WHERE state NOT IN ('Closed','Cancelled') AND plan_id IS NOT NULL;
CREATE INDEX facility_order_date ON facility_orders(institution_id,campus_id,created_at DESC);
CREATE INDEX facility_order_due ON facility_orders(due,institution_id,campus_id) WHERE state IN ('Assigned','In progress');
CREATE TABLE facility_events(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,order_id uuid NOT NULL,version int NOT NULL,
 actor uuid NOT NULL REFERENCES auth_profiles,action text NOT NULL,note text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,order_id,version),
 FOREIGN KEY(institution_id,campus_id,order_id) REFERENCES facility_orders
);
CREATE TABLE facility_reminders(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,subject uuid NOT NULL,stage text NOT NULL,
 recipient uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,subject,stage,recipient)
);
CREATE TABLE facility_scans(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 checked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(institution_id,campus_id)
);
