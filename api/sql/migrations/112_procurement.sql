INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('PROCUREMENT','Procurement & Inventory','STORE','Purchase orders, goods receipts and stock',74)
ON CONFLICT(feature_code) DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'PROCUREMENT','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='PROCUREMENT' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('procurement.view','View purchase orders and stock','STORE'),
 ('procurement.manage','Maintain products and submit orders','STORE'),
 ('procurement.approve','Review purchase orders','STORE'),
 ('procurement.stock','Receive and issue inventory','STORE'),
 ('procurement.invoice','Match supplier invoices to goods receipts','STORE')
ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='PROCUREMENT' AND p.permission_code LIKE 'procurement.%' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code LIKE 'procurement.%' AND (r.role_code='SUPER_ADMIN'
 OR (r.role_code IN ('CAMPUS_ADMIN','STORE_MANAGER') AND p.permission_code IN ('procurement.view','procurement.manage','procurement.stock'))
 OR (r.role_code IN ('CHAIRMAN_FOUNDER','PRINCIPAL') AND p.permission_code IN ('procurement.view','procurement.approve')))
ON CONFLICT DO NOTHING;

CREATE TABLE store_products(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 sku text NOT NULL,name text NOT NULL,unit text NOT NULL,minimum integer NOT NULL CHECK(minimum>=0),
 stock bigint NOT NULL DEFAULT 0 CHECK(stock>=0),created_by uuid NOT NULL REFERENCES auth_profiles,
 PRIMARY KEY(institution_id,campus_id,sku)
);
CREATE TABLE store_orders(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 po text NOT NULL,vendor text NOT NULL,category text NOT NULL,purpose text NOT NULL,
 maker uuid NOT NULL REFERENCES auth_accounts,created_by uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now(),state text NOT NULL DEFAULT 'Pending'
 CHECK(state IN ('Pending','Approved','Rejected')),reviewer uuid REFERENCES auth_profiles,reason text,reviewed_at timestamptz,
 PRIMARY KEY(institution_id,campus_id,po)
);
CREATE INDEX store_orders_by_date ON store_orders(institution_id,campus_id,created_at DESC);
CREATE TABLE store_lines(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,po text NOT NULL,sku text NOT NULL,
 quantity integer NOT NULL CHECK(quantity>0),price bigint NOT NULL CHECK(price>0),
 received integer NOT NULL DEFAULT 0 CHECK(received BETWEEN 0 AND quantity),
 PRIMARY KEY(institution_id,campus_id,po,sku),
 FOREIGN KEY(institution_id,campus_id,po) REFERENCES store_orders,
 FOREIGN KEY(institution_id,campus_id,sku) REFERENCES store_products
);
CREATE TABLE store_movements(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,ref text NOT NULL,
 po text,purpose text NOT NULL,created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,ref),
 FOREIGN KEY(institution_id,campus_id,po) REFERENCES store_orders
);
CREATE INDEX store_moves_by_date ON store_movements(institution_id,campus_id,created_at DESC);
CREATE TABLE store_inventory_transactions(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,ref text NOT NULL,sku text NOT NULL,
 delta integer NOT NULL CHECK(delta<>0),price bigint NOT NULL CHECK(price>=0),
 PRIMARY KEY(institution_id,campus_id,ref,sku),
 FOREIGN KEY(institution_id,campus_id,ref) REFERENCES store_movements,
 FOREIGN KEY(institution_id,campus_id,sku) REFERENCES store_products
);
CREATE TABLE store_invoices(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,ref text NOT NULL,bill_id uuid NOT NULL UNIQUE,
 PRIMARY KEY(institution_id,campus_id,ref,bill_id),
 FOREIGN KEY(institution_id,campus_id,ref) REFERENCES store_movements,
 FOREIGN KEY(institution_id,campus_id,bill_id) REFERENCES expense_bills(institution_id,campus_id,id)
);
