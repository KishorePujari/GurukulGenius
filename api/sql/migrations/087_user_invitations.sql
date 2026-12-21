INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('USER_INVITATIONS','User Invitations','USERS','Invite eligible school contacts',33),
       ('STUDENT_INVITATIONS','Student Invitations','USERS','Allow direct student sign-in invitations',34)
ON CONFLICT(feature_code) DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT code,'PRODUCT',NULL,code='USER_INVITATIONS','{}',now(),now()
FROM (VALUES ('USER_INVITATIONS'),('STUDENT_INVITATIONS')) c(code)
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code=code AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('invitations.view','View invitations','USERS',true,now(),now()),
       ('invitations.manage','Manage invitations','USERS',true,now(),now())
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='USER_INVITATIONS' AND p.permission_code IN ('invitations.view','invitations.manage')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('COMPANY_CEO','COMPANY_ASSOCIATE','SUPER_ADMIN','CAMPUS_ADMIN')
AND p.permission_code IN ('invitations.view','invitations.manage')
ON CONFLICT(role_id,permission_id) DO NOTHING;

INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
VALUES ('USER_INVITATIONS','School invitations','Invitations to new school profiles','USER_INVITATIONS')
ON CONFLICT(notification_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS user_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 role_code text NOT NULL REFERENCES roles(role_code),
 mobile_lookup bytea NOT NULL,
 token_hash text UNIQUE,
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 activated_at timestamptz,
 profile_id uuid REFERENCES auth_profiles ON DELETE SET NULL,
 created_by uuid NOT NULL REFERENCES auth_profiles,
 channel text NOT NULL,
 delivery bytea,
 attempts integer NOT NULL DEFAULT 0,
 next_attempt timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(institution_id,campus_id,role_code,mobile_lookup)
);
CREATE INDEX IF NOT EXISTS invitations_queue ON user_invitations(next_attempt) WHERE delivery IS NOT NULL;

CREATE OR REPLACE VIEW school_invite_contacts AS
SELECT s.institution_id,s.campus_id,p.id AS source_id,p.full_name AS name,'PARENT'::text AS role_code,
 p.mobile_number AS mobile,p.imported_mobile,p.email,coalesce(p.mobile_lookup,contact_index(p.mobile_number)) AS lookup
FROM students s JOIN student_parents p ON p.student_id=s.id
WHERE s.is_active AND NOT s.soft_deleted
UNION ALL
SELECT s.institution_id,s.campus_id,s.id,s.full_name,'STUDENT',s.student_mobile,NULL::bytea,s.student_email,contact_index(s.student_mobile)
FROM students s WHERE s.is_active AND NOT s.soft_deleted
UNION ALL
SELECT s.institution_id,s.primary_campus_id,s.id,s.full_name,
 CASE WHEN e.staff_category='TEACHING' THEN 'TEACHER' ELSE e.role_code END,
 c.mobile_primary,c.imported_mobile,c.email_official,coalesce(c.mobile_lookup,contact_index(c.mobile_primary))
FROM staff s JOIN staff_contacts c ON c.staff_id=s.id JOIN staff_employment e ON e.staff_id=s.id
WHERE s.is_active AND NOT s.soft_deleted AND e.employment_status='ACTIVE'
 AND (e.staff_category='TEACHING' OR e.role_code IN ('LIBRARIAN','FRONT_DESK','SECURITY','DRIVER','ATTENDANT'));
