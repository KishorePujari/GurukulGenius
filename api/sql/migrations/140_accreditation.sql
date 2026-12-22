INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('ACCREDITATION','Accreditation and Quality','GENERAL','Self-assessment and quality improvement',45) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'ACCREDITATION','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='ACCREDITATION' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('accreditation.view','View quality reviews','GENERAL'),('accreditation.manage','Manage quality reviews and evidence','GENERAL')
 ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='ACCREDITATION' AND p.permission_code IN ('accreditation.view','accreditation.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL')
 OR (r.role_code='VICE_PRINCIPAL' AND p.permission_code='accreditation.view'))
 AND p.permission_code IN ('accreditation.view','accreditation.manage') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS quality_cycles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 framework text NOT NULL, name text NOT NULL, deadline date NOT NULL,
 stage text NOT NULL DEFAULT 'Draft' CHECK(stage IN ('Draft','Review','Final')),
 revision int NOT NULL DEFAULT 1, UNIQUE(institution_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS quality_cycle_name ON quality_cycles(institution_id,coalesce(campus_id::text,''),lower(framework),lower(name));
CREATE TABLE IF NOT EXISTS quality_indicators(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL, campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 cycle_id uuid NOT NULL, domain text NOT NULL, name text NOT NULL, target int NOT NULL CHECK(target BETWEEN 1 AND 100),
 weight int NOT NULL CHECK(weight BETWEEN 1 AND 100), owner uuid REFERENCES auth_profiles ON DELETE SET NULL,
 FOREIGN KEY(institution_id,cycle_id) REFERENCES quality_cycles(institution_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS quality_indicator_name ON quality_indicators(institution_id,cycle_id,lower(domain),lower(name));
CREATE TABLE IF NOT EXISTS quality_reviews(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL, campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 indicator_id uuid NOT NULL, revision int NOT NULL, score int NOT NULL CHECK(score BETWEEN 0 AND 100),
 notes text NOT NULL, improvement text, due date, actor uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 mime text, encrypted bytea, evidence_id uuid REFERENCES governance_events ON DELETE SET NULL,
 FOREIGN KEY(institution_id,indicator_id) REFERENCES quality_indicators(institution_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,indicator_id,revision)
);
CREATE TABLE IF NOT EXISTS quality_decisions(
 institution_id uuid NOT NULL, campus_id uuid REFERENCES campuses ON DELETE CASCADE, cycle_id uuid NOT NULL,
 revision int NOT NULL, stage text NOT NULL, notes text NOT NULL, actor uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,cycle_id,revision),
 FOREIGN KEY(institution_id,cycle_id) REFERENCES quality_cycles(institution_id,id) ON DELETE CASCADE
);
