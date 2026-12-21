INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('exams.marks.entry','Enter assigned marks','EXAMS',true,now(),now()),
 ('exams.report','View exam analytics','EXAMS',true,now(),now()),
 ('exams.export','Download report cards','EXAMS',true,now(),now())
ON CONFLICT(permission_code) DO NOTHING;

INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='EXAMS_MANAGEMENT' AND p.permission_code IN
 ('exams.view','exams.manage','exams.marks.entry','exams.report','exams.export')
ON CONFLICT(capability_id,permission_id) DO NOTHING;

INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('exams.view','exams.manage','exams.marks.entry','exams.report','exams.export')
 AND (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL')
 OR (r.role_code='TEACHER' AND p.permission_code IN ('exams.view','exams.marks.entry'))
 OR (r.role_code IN ('PARENT','STUDENT') AND p.permission_code IN ('exams.view','exams.export'))
 OR (r.role_code='CHAIRMAN_FOUNDER' AND p.permission_code='exams.report'))
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS exam_cycles (
 id uuid PRIMARY KEY, institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 academic_year_id uuid NOT NULL REFERENCES institution_academic_years ON DELETE CASCADE,
 section_id uuid NOT NULL REFERENCES campus_course_sections ON DELETE CASCADE,
 version integer NOT NULL, state text NOT NULL CHECK(state IN ('Draft','Scheduled','Published')),
 data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS exam_cycles_scope ON exam_cycles(institution_id,campus_id,academic_year_id,section_id);
CREATE TABLE IF NOT EXISTS exam_changes (
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,exam_id uuid NOT NULL,version integer NOT NULL,
 actor_id uuid NOT NULL REFERENCES auth_profiles, action text NOT NULL,reason text,
 snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,exam_id,version),
 FOREIGN KEY(institution_id,campus_id,exam_id) REFERENCES exam_cycles(institution_id,campus_id,id) ON DELETE CASCADE
);
