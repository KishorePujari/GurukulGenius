INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('lms.ai_tutor.use','Use the student learning assistant','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code='lms.ai_tutor.use' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code='STUDENT' AND p.permission_code='lms.ai_tutor.use' ON CONFLICT DO NOTHING;

-- One usage summary per student and lesson. Never persist prompts or model replies.
CREATE TABLE IF NOT EXISTS lms_tutor_usage(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,section uuid NOT NULL,subject uuid NOT NULL,
 item uuid NOT NULL,student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 requests int NOT NULL DEFAULT 1,last_used timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,year_id,section,subject,student,item),
 FOREIGN KEY(institution_id,campus_id,year_id,section,subject,item)
 REFERENCES lms_items(institution_id,campus_id,year_id,section,subject,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS lms_tutor_recent ON lms_tutor_usage(institution_id,campus_id,student,last_used DESC);
