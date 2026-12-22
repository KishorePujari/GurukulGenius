INSERT INTO roles(role_code,role_name,role_scope) VALUES ('VENDOR','School Store Vendor','CAMPUS') ON CONFLICT DO NOTHING;
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('store.returns','Process student returns and exchanges','STORE'),
 ('store.vendors','Assign and revoke store vendors','STORE'),
 ('store.fulfil','Distribute assigned vendor kits','STORE'),
 ('procurement.damage','Quarantine, restore and write off goods','STORE'),
 ('procurement.transfer','Dispatch and accept stock transfers','STORE') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE (c.feature_code='SCHOOL_STORE' AND p.permission_code IN ('store.returns','store.vendors','store.fulfil'))
 OR (c.feature_code='PROCUREMENT' AND p.permission_code IN ('procurement.damage','procurement.transfer'))
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE
 (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','STORE_MANAGER') AND p.permission_code IN ('store.returns','procurement.damage','procurement.transfer'))
 OR (r.role_code='SUPER_ADMIN' AND p.permission_code='store.vendors')
 OR (r.role_code='VENDOR' AND p.permission_code IN ('store.view','store.fulfil')) ON CONFLICT DO NOTHING;

ALTER TABLE store_products ADD COLUMN damaged bigint NOT NULL DEFAULT 0 CHECK(damaged>=0);
ALTER TABLE store_movements ADD COLUMN operation text;
ALTER TABLE store_inventory_transactions ADD COLUMN quarantine_delta integer NOT NULL DEFAULT 0,
 DROP CONSTRAINT store_inventory_transactions_delta_check,
 ADD CHECK(delta<>0 OR quarantine_delta<>0);
CREATE TABLE store_transfers(
 institution_id uuid NOT NULL,source_id uuid NOT NULL,destination_id uuid NOT NULL,
 ref text NOT NULL,sku text NOT NULL,quantity integer NOT NULL CHECK(quantity>0),
 state text NOT NULL DEFAULT 'Transit' CHECK(state IN ('Transit','Received','Cancelled')),
 sent_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,resolved_by uuid REFERENCES auth_profiles,
 PRIMARY KEY(institution_id,ref),CHECK(source_id<>destination_id),
 FOREIGN KEY(institution_id,source_id,ref) REFERENCES store_movements,
 FOREIGN KEY(institution_id,source_id,sku) REFERENCES store_products,
 FOREIGN KEY(institution_id,destination_id,sku) REFERENCES store_products
);
CREATE INDEX store_incoming ON store_transfers(institution_id,destination_id,state);
CREATE INDEX store_outgoing ON store_transfers(institution_id,source_id,state);
CREATE TABLE store_vendor_grants(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,kit_id uuid NOT NULL,
 vendor_id uuid NOT NULL REFERENCES auth_profiles,assigned_by uuid NOT NULL REFERENCES auth_profiles,
 assigned_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,year_id,kit_id),
 FOREIGN KEY(institution_id,campus_id,year_id,kit_id) REFERENCES store_kits
);
CREATE INDEX store_grant_profile ON store_vendor_grants(institution_id,campus_id,year_id,vendor_id);
