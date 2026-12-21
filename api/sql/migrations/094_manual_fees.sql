INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('fees.plan.manage','Manage fee plans and issue invoices','FEES'),
 ('fees.collect','Record manual collections','FEES')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code IN ('fees.collect','fees.plan.manage')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN') AND p.permission_code IN ('fees.collect','fees.plan.manage'))
 OR (r.role_code='FEE_COLLECTOR' AND p.permission_code='fees.collect')
 OR (r.role_code IN ('PARENT','STUDENT') AND p.permission_code='fees.view')
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS fee_plans(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,year_id uuid NOT NULL REFERENCES institution_academic_years,
 name text NOT NULL, components jsonb NOT NULL, total bigint NOT NULL CHECK(total>0),due date NOT NULL,
 created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(institution_id,campus_id,year_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS fee_plan_name ON fee_plans(institution_id,campus_id,year_id,lower(name));
CREATE TABLE IF NOT EXISTS fee_invoices(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL,campus_id uuid NOT NULL,
 year_id uuid NOT NULL,plan_id uuid NOT NULL,student_id uuid NOT NULL REFERENCES students,
 created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,year_id,plan_id) REFERENCES fee_plans(institution_id,campus_id,year_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,campus_id,year_id,student_id,plan_id),UNIQUE(institution_id,campus_id,id)
);
CREATE TABLE IF NOT EXISTS fee_collections(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid NOT NULL,
 amount bigint NOT NULL CHECK(amount>0),method text NOT NULL,reference text NOT NULL,
 created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,reference)
);
CREATE INDEX IF NOT EXISTS fee_receipts ON fee_collections(institution_id,campus_id,invoice_id);
