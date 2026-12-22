INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('SURVEYS','Surveys and Feedback','GENERAL','Anonymous institutional feedback',46) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'SURVEYS','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='SURVEYS' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('surveys.view','View eligible surveys','GENERAL'),('surveys.manage','Manage surveys and reports','GENERAL')
 ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='SURVEYS' AND p.permission_code IN ('surveys.view','surveys.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL')
 OR (r.role_code IN ('PARENT','STUDENT') AND p.permission_code='surveys.view'))
 AND p.permission_code IN ('surveys.view','surveys.manage') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS survey_forms(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 title text NOT NULL, category text NOT NULL CHECK(category IN ('Parent satisfaction','Teacher evaluation','Student feedback')),
 audience text NOT NULL CHECK(audience IN ('PARENT','STUDENT')), teacher uuid REFERENCES staff(id),
 questions text[] NOT NULL CHECK(cardinality(questions) BETWEEN 1 AND 10),
 deadline date NOT NULL, closed boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((category='Teacher evaluation')=(teacher IS NOT NULL)),
 UNIQUE(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS survey_calendar ON survey_forms(institution_id,campus_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS survey_title ON survey_forms(institution_id,campus_id,lower(title),audience,deadline,coalesce(teacher::text,''));
CREATE TABLE IF NOT EXISTS survey_participation(
 institution_id uuid NOT NULL, campus_id uuid NOT NULL, survey_id uuid NOT NULL, account_id uuid NOT NULL,
 PRIMARY KEY(institution_id,campus_id,survey_id,account_id),
 FOREIGN KEY(institution_id,campus_id,survey_id) REFERENCES survey_forms(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS survey_totals(
 institution_id uuid NOT NULL, campus_id uuid NOT NULL, survey_id uuid NOT NULL,
 responses int NOT NULL DEFAULT 0, sums bigint[] NOT NULL, favorable int[] NOT NULL,
 positive int NOT NULL DEFAULT 0, negative int NOT NULL DEFAULT 0, mixed int NOT NULL DEFAULT 0, unclassified int NOT NULL DEFAULT 0,
 PRIMARY KEY(institution_id,campus_id,survey_id),
 FOREIGN KEY(institution_id,campus_id,survey_id) REFERENCES survey_forms(institution_id,campus_id,id) ON DELETE CASCADE
);
