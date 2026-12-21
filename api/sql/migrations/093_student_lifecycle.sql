INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('ADMISSIONS','Admissions','STUDENTS','Enquiries, reservations and enrollment',211)
ON CONFLICT(feature_code) DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,is_enabled,config_json,created_at,updated_at)
SELECT 'ADMISSIONS','PRODUCT',true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='ADMISSIONS' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('admissions.view','View admissions','STUDENTS'),('admissions.manage','Process admissions','STUDENTS'),
 ('admissions.approve','Approve enrollment','STUDENTS'),('students.promote','Manage student movement','STUDENTS'),
 ('certificates.manage','Issue student certificates','STUDENTS')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE (c.feature_code='ADMISSIONS' AND p.permission_code IN ('admissions.view','admissions.manage','admissions.approve'))
 OR (c.feature_code='STUDENT_MANAGEMENT' AND p.permission_code IN ('students.promote','certificates.manage'))
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('admissions.view','admissions.manage','admissions.approve','students.promote','certificates.manage')
 AND (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL')
 OR (r.role_code='FRONT_DESK' AND p.permission_code IN ('admissions.view','admissions.manage'))
 OR (r.role_code='PARENT' AND p.permission_code='admissions.view'))
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS admission_limits(
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 section_id uuid NOT NULL REFERENCES campus_course_sections ON DELETE CASCADE,
 seats integer NOT NULL CHECK(seats>0),PRIMARY KEY(institution_id,campus_id,section_id)
);
CREATE TABLE IF NOT EXISTS admission_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 section_id uuid NOT NULL REFERENCES campus_course_sections,
 applicant text NOT NULL, contact bytea NOT NULL, phone_key bytea NOT NULL, masked text NOT NULL,
 source text NOT NULL, status text NOT NULL DEFAULT 'Enquiry', created_by uuid NOT NULL REFERENCES auth_accounts,
 student_id uuid REFERENCES students ON DELETE CASCADE, fee_plan text, documents text,
 created_at timestamptz NOT NULL DEFAULT now(),version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS admission_duplicate ON admission_requests
 (institution_id,campus_id,section_id,lower(applicant),phone_key) WHERE status<>'Cancelled';
CREATE INDEX IF NOT EXISTS admission_lookup ON admission_requests(institution_id,campus_id,created_at DESC);
CREATE TABLE IF NOT EXISTS student_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,student_id uuid NOT NULL REFERENCES students ON DELETE CASCADE,
 kind text NOT NULL, details jsonb NOT NULL, actor_id uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_history ON student_events(institution_id,campus_id,student_id,created_at DESC);
