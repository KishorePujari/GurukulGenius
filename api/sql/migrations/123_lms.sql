INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('LMS','Learning Management','ACADEMICS','Learning resources, assessments and student progress',38) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'LMS','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='LMS' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('lms.view','View learning resources','ACADEMICS'),('lms.content.manage','Manage learning materials','ACADEMICS'),
 ('lms.quiz.manage','Manage tests and question bank','ACADEMICS'),('lms.report.view','Review class learning progress','ACADEMICS'),
 ('lms.attempt','Complete assigned learning activities','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code IN ('lms.view','lms.content.manage','lms.quiz.manage','lms.report.view','lms.attempt')
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL','TEACHER')
 AND p.permission_code IN ('lms.view','lms.content.manage','lms.quiz.manage','lms.report.view'))
 OR (r.role_code='PARENT' AND p.permission_code='lms.view')
 OR (r.role_code='STUDENT' AND p.permission_code IN ('lms.view','lms.attempt')) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS lms_questions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 section uuid NOT NULL REFERENCES campus_course_sections(id),subject uuid NOT NULL REFERENCES institution_subjects(id),
 question jsonb NOT NULL,author uuid NOT NULL REFERENCES auth_profiles(id),created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lms_bank ON lms_questions(institution_id,campus_id,year_id,section,subject,created DESC);
CREATE TABLE IF NOT EXISTS lms_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 section uuid NOT NULL REFERENCES campus_course_sections(id),subject uuid NOT NULL REFERENCES institution_subjects(id),
 kind text NOT NULL CHECK(kind IN ('Reading','Worksheet','Document','Video','Assessment','Practice')),
 title text NOT NULL,topic text NOT NULL,body jsonb NOT NULL,due timestamptz,
 state text NOT NULL DEFAULT 'Draft' CHECK(state IN ('Draft','Published','Archived')),
 author uuid NOT NULL REFERENCES auth_profiles(id),created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(institution_id,campus_id,year_id,section,subject,id)
);
CREATE TABLE IF NOT EXISTS lms_results(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,section uuid NOT NULL,subject uuid NOT NULL,
 item uuid NOT NULL,student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 attempt integer NOT NULL CHECK(attempt BETWEEN 1 AND 10),score int,total int,answers jsonb,
 recorded timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(institution_id,campus_id,year_id,section,subject,student,item,attempt),
 FOREIGN KEY(institution_id,campus_id,year_id,section,subject,item)
 REFERENCES lms_items(institution_id,campus_id,year_id,section,subject,id) ON DELETE CASCADE
);
