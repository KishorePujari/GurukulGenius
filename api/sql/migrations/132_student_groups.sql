INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('lms.groups.view','View clubs, houses and councils','ACADEMICS'),
 ('lms.groups.manage','Manage student groups and house points','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code IN ('lms.groups.view','lms.groups.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL','TEACHER','PARENT','STUDENT')
 AND p.permission_code='lms.groups.view')
 OR (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL') AND p.permission_code='lms.groups.manage')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS lms_groups(
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN ('House','Club','Council')),
 name text NOT NULL,description text NOT NULL,
 PRIMARY KEY(institution_id,campus_id,year_id,id),
 UNIQUE(institution_id,campus_id,year_id,id,kind)
);
CREATE UNIQUE INDEX IF NOT EXISTS lms_group_name ON lms_groups(institution_id,campus_id,year_id,kind,lower(name));

CREATE TABLE IF NOT EXISTS lms_group_members(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
 group_id uuid NOT NULL,kind text NOT NULL,student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 leadership text NOT NULL,version uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(institution_id,campus_id,year_id,student,group_id),
 FOREIGN KEY(institution_id,campus_id,year_id,group_id,kind)
 REFERENCES lms_groups(institution_id,campus_id,year_id,id,kind) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS lms_one_house ON lms_group_members(institution_id,campus_id,year_id,student) WHERE kind='House';

CREATE TABLE IF NOT EXISTS lms_house_contests(
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(),title text NOT NULL,day date NOT NULL,
 houses uuid[] NOT NULL,revision integer NOT NULL DEFAULT 0,scores jsonb,
 PRIMARY KEY(institution_id,campus_id,year_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS lms_contest_name ON lms_house_contests(institution_id,campus_id,year_id,day,lower(title));
CREATE TABLE IF NOT EXISTS lms_house_points(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
 house uuid NOT NULL,kind text NOT NULL DEFAULT 'House' CHECK(kind='House'),
 request uuid NOT NULL,actor uuid NOT NULL REFERENCES auth_profiles(id),
 delta integer NOT NULL CHECK(delta<>0),reason text NOT NULL,contest uuid,
 recorded timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(institution_id,campus_id,year_id,request,house),
 FOREIGN KEY(institution_id,campus_id,year_id,house,kind)
 REFERENCES lms_groups(institution_id,campus_id,year_id,id,kind) ON DELETE CASCADE,
 FOREIGN KEY(institution_id,campus_id,year_id,contest)
 REFERENCES lms_house_contests(institution_id,campus_id,year_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS lms_points_recent ON lms_house_points(institution_id,campus_id,year_id,recorded DESC);
