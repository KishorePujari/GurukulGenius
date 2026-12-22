ALTER TABLE lms_items DROP CONSTRAINT IF EXISTS lms_items_kind_check;
ALTER TABLE lms_items ADD CONSTRAINT lms_items_kind_check CHECK
  (kind IN ('Reading','Worksheet','Document','Video','Assessment','Practice','Diagnostic','Adaptive','LifeSkill'));

INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('lms.life_skills.manage','Assign and assess life skills','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code='lms.life_skills.manage' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL','TEACHER')
AND p.permission_code='lms.life_skills.manage' ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS lms_skill_responses(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,section uuid NOT NULL,subject uuid NOT NULL,
 student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,item uuid NOT NULL,
 choice smallint NOT NULL CHECK(choice BETWEEN 0 AND 2),reflection text NOT NULL,
 decision boolean NOT NULL,ratings smallint[],feedback text,reviewer uuid REFERENCES auth_profiles(id),
 reviewed_at timestamptz,
 PRIMARY KEY(institution_id,campus_id,year_id,section,subject,student,item),
 FOREIGN KEY(institution_id,campus_id,year_id,section,subject,item)
 REFERENCES lms_items(institution_id,campus_id,year_id,section,subject,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS lms_skills_pending ON lms_skill_responses
 (institution_id,campus_id,year_id,section,subject,item) WHERE reviewed_at IS NULL;
