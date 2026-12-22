INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('SCHOOL_STORE','School Store','STORE','Class kits and student distribution',75) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'SCHOOL_STORE','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='SCHOOL_STORE' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('store.view','View school store allocations','STORE'),
 ('store.manage','Create and allocate class kits','STORE'),
 ('store.distribute','Hand out school supplies','STORE')
ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='SCHOOL_STORE' AND p.permission_code IN ('store.view','store.manage','store.distribute')
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('store.view','store.manage','store.distribute') AND
 (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','STORE_MANAGER') OR
 (p.permission_code='store.view' AND r.role_code IN ('PRINCIPAL','CHAIRMAN_FOUNDER','PARENT','STUDENT')))
ON CONFLICT DO NOTHING;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
VALUES('STORE_UPDATE','School Store','Student kit and collection updates','SCHOOL_STORE') ON CONFLICT DO NOTHING;

CREATE TABLE store_kits(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 year_id uuid NOT NULL REFERENCES institution_academic_years,id uuid NOT NULL DEFAULT gen_random_uuid(),
 section_id uuid NOT NULL REFERENCES campus_course_sections,name text NOT NULL,items jsonb NOT NULL,
 plan_id uuid,created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,year_id,id),
 FOREIGN KEY(institution_id,campus_id,year_id,plan_id) REFERENCES fee_plans(institution_id,campus_id,year_id,id),
 UNIQUE(institution_id,campus_id,year_id,plan_id)
);
CREATE UNIQUE INDEX store_kit_name ON store_kits(institution_id,campus_id,year_id,section_id,lower(name));
CREATE TABLE store_allocations(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
 kit_id uuid NOT NULL,student_id uuid NOT NULL REFERENCES students,id uuid NOT NULL DEFAULT gen_random_uuid(),
 invoice_id uuid UNIQUE,created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,year_id,id),
 UNIQUE(institution_id,campus_id,year_id,kit_id,student_id),
 FOREIGN KEY(institution_id,campus_id,year_id,kit_id) REFERENCES store_kits(institution_id,campus_id,year_id,id),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id)
);
CREATE INDEX store_ward ON store_allocations(institution_id,campus_id,year_id,student_id);
CREATE TABLE store_handovers(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
 allocation_id uuid NOT NULL,ref text NOT NULL,created_by uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(institution_id,campus_id,ref),
 FOREIGN KEY(institution_id,campus_id,year_id,allocation_id) REFERENCES store_allocations,
 FOREIGN KEY(institution_id,campus_id,ref) REFERENCES store_movements
);
CREATE INDEX store_handover_log ON store_handovers(institution_id,campus_id,year_id,allocation_id);
