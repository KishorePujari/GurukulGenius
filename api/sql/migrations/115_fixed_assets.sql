INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('FIXED_ASSETS','Fixed Assets','STORE','Asset register, custody and verification',76) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'FIXED_ASSETS','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='FIXED_ASSETS' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('assets.view','View campus assets','STORE'),
 ('assets.manage','Register assets, maintain and assign custody','STORE'),
 ('assets.verify','Perform physical asset verification','STORE') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FIXED_ASSETS' AND p.permission_code IN ('assets.view','assets.manage','assets.verify')
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('assets.view','assets.manage','assets.verify') AND
 (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','STORE_MANAGER') OR
 (p.permission_code='assets.view' AND r.role_code IN ('PRINCIPAL','CHAIRMAN_FOUNDER'))) ON CONFLICT DO NOTHING;

CREATE TABLE asset_register(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 tag text NOT NULL,name text NOT NULL,category text NOT NULL,location text NOT NULL,
 serial text,sku text,ref text,started date NOT NULL,cost bigint NOT NULL CHECK(cost>0),
 salvage bigint NOT NULL CHECK(salvage BETWEEN 0 AND cost),life int NOT NULL CHECK(life>0),
 warranty date,service_due date,frequency int CHECK(frequency>0),custodian uuid REFERENCES staff,
 version int NOT NULL DEFAULT 1,created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,tag),UNIQUE(institution_id,tag),UNIQUE(institution_id,serial),
 FOREIGN KEY(institution_id,campus_id,ref) REFERENCES store_movements
);
CREATE INDEX asset_service ON asset_register(institution_id,campus_id,service_due);
CREATE INDEX asset_warranty ON asset_register(institution_id,campus_id,warranty);
CREATE TABLE asset_events(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,tag text NOT NULL,version int NOT NULL,
 kind text NOT NULL,details jsonb NOT NULL,actor uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,tag,version),
 FOREIGN KEY(institution_id,campus_id,tag) REFERENCES asset_register
);
CREATE TABLE asset_rounds(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 id uuid NOT NULL DEFAULT gen_random_uuid(),label text NOT NULL,opened timestamptz NOT NULL DEFAULT now(),
 opened_by uuid NOT NULL REFERENCES auth_profiles,closed timestamptz,closed_by uuid REFERENCES auth_profiles,
 inventory boolean NOT NULL,PRIMARY KEY(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX asset_open ON asset_rounds(institution_id,campus_id) WHERE closed IS NULL;
CREATE TABLE asset_checks(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,round_id uuid NOT NULL,kind text NOT NULL,
 code text NOT NULL,name text NOT NULL,location text,expected bigint NOT NULL,actual bigint CHECK(actual>=0),
 condition text,note text,checked_by uuid REFERENCES auth_profiles,checked_at timestamptz,
 PRIMARY KEY(institution_id,campus_id,round_id,kind,code),
 FOREIGN KEY(institution_id,campus_id,round_id) REFERENCES asset_rounds
);
