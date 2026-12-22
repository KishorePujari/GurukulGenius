INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('ALUMNI','Alumni and Careers','ACADEMICS','Graduate network, mentoring and career opportunities',40) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'ALUMNI','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='ALUMNI' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('alumni.view','Access alumni and careers','ACADEMICS'),('alumni.manage','Coordinate alumni and placements','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='ALUMNI' AND p.permission_code IN ('alumni.view','alumni.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('STUDENT','ALUMNI_USER','SUPER_ADMIN','CAMPUS_ADMIN','ALUMNI_COORDINATOR','PRINCIPAL') AND p.permission_code='alumni.view')
 OR (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','ALUMNI_COORDINATOR','PRINCIPAL') AND p.permission_code='alumni.manage')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS career_members(
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(),student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 account uuid NOT NULL REFERENCES auth_accounts(id),batch integer NOT NULL,profession text NOT NULL,
 listed boolean NOT NULL,mentor boolean NOT NULL,state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Approved','Rejected')),
 PRIMARY KEY(institution_id,campus_id,id),UNIQUE(institution_id,campus_id,student),UNIQUE(institution_id,campus_id,account)
);
CREATE INDEX IF NOT EXISTS career_directory ON career_members(institution_id,campus_id,state,batch DESC);
CREATE TABLE IF NOT EXISTS career_exchanges(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),
 sender uuid NOT NULL REFERENCES auth_accounts(id),student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 recipient uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('Mentorship','Connection')),
 state text NOT NULL CHECK(state IN ('Review','Invited','Connected','Moderation','Answered','Declined','Ended')),
 question bytea,answer bytea,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,recipient) REFERENCES career_members(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS career_pending ON career_exchanges(institution_id,campus_id,sender,recipient,kind)
 WHERE state IN ('Review','Invited','Moderation','Connected');
CREATE TABLE IF NOT EXISTS career_posts(
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN ('Guidance','Internship','Placement')),
 title text NOT NULL,organization text NOT NULL,description text NOT NULL,deadline date NOT NULL,
 closed boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,id)
);
CREATE TABLE IF NOT EXISTS career_applications(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),post uuid NOT NULL,
 student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,account uuid NOT NULL REFERENCES auth_accounts(id),
 statement bytea NOT NULL,state text NOT NULL DEFAULT 'Applied' CHECK(state IN
 ('Applied','Shortlisted','Offered','Accepted','Rejected','Declined','Withdrawn')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,id),UNIQUE(institution_id,campus_id,post,student),
 FOREIGN KEY(institution_id,campus_id,post) REFERENCES career_posts(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS career_milestones(
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(),student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 account uuid NOT NULL REFERENCES auth_accounts(id),day date NOT NULL,details bytea NOT NULL,
 PRIMARY KEY(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS career_timeline ON career_milestones(institution_id,campus_id,student,account,day DESC);
CREATE INDEX IF NOT EXISTS career_applicant ON career_applications(institution_id,campus_id,student,updated_at DESC);
CREATE INDEX IF NOT EXISTS career_sender ON career_exchanges(institution_id,campus_id,sender,created_at DESC);
CREATE INDEX IF NOT EXISTS career_recipient ON career_exchanges(institution_id,campus_id,recipient,created_at DESC);
