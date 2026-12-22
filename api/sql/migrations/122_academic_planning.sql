INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('ACADEMIC_PLANNING','Academic Planning','ACADEMICS','Syllabus, lesson plans and curriculum coverage',37) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'ACADEMIC_PLANNING','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='ACADEMIC_PLANNING' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('planning.view','View syllabus and coverage','ACADEMICS'),
 ('planning.manage','Manage syllabus and review campus teaching','ACADEMICS'),
 ('planning.teach','Plan and record assigned lessons','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='ACADEMIC_PLANNING' AND p.permission_code IN ('planning.view','planning.manage','planning.teach') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL') AND p.permission_code IN ('planning.view','planning.manage'))
 OR (r.role_code='TEACHER' AND p.permission_code IN ('planning.view','planning.teach'))
 OR (r.role_code IN ('PARENT','STUDENT') AND p.permission_code='planning.view') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS planning_units(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 section uuid NOT NULL REFERENCES campus_course_sections(id),
 subject uuid NOT NULL REFERENCES institution_subjects(id),
 title text NOT NULL, objective text NOT NULL, target int NOT NULL CHECK(target BETWEEN 1 AND 500),
 due date NOT NULL, published boolean NOT NULL DEFAULT false, version int NOT NULL DEFAULT 1,
 UNIQUE(institution_id,campus_id,year_id,section,subject,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS planning_title ON planning_units(institution_id,campus_id,year_id,section,subject,lower(title));
CREATE TABLE IF NOT EXISTS planning_lessons(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL,campus_id uuid NOT NULL,
 year_id uuid NOT NULL,section uuid NOT NULL,subject uuid NOT NULL,unit uuid NOT NULL,
 teacher uuid NOT NULL REFERENCES staff(id), day date NOT NULL, period int NOT NULL CHECK(period BETWEEN 1 AND 20),
 topic text NOT NULL,activity text NOT NULL,reflection text,version int NOT NULL DEFAULT 1,
 state text NOT NULL DEFAULT 'Planned' CHECK(state IN ('Planned','Completed','Cancelled')),
 recorded_at timestamptz,
 FOREIGN KEY(institution_id,campus_id,year_id,section,subject,unit)
 REFERENCES planning_units(institution_id,campus_id,year_id,section,subject,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS planning_section_slot ON planning_lessons(institution_id,campus_id,year_id,section,day,period) WHERE state<>'Cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS planning_teacher_slot ON planning_lessons(institution_id,teacher,day,period) WHERE state<>'Cancelled';
CREATE INDEX IF NOT EXISTS planning_unit_progress ON planning_lessons(institution_id,campus_id,year_id,unit,state);
