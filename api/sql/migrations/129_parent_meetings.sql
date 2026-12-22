INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('lms.ptm.book','Book parent meetings and follow up','ACADEMICS'),
 ('lms.ptm.manage','Host parent meetings and assess improvement','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code IN ('lms.ptm.book','lms.ptm.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code='TEACHER' AND p.permission_code='lms.ptm.manage')
   OR (r.role_code='PARENT' AND p.permission_code='lms.ptm.book') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS lms_parent_meetings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 section uuid NOT NULL REFERENCES campus_course_sections(id),subject uuid NOT NULL REFERENCES institution_subjects(id),
 host uuid NOT NULL REFERENCES auth_accounts(id),teacher uuid NOT NULL REFERENCES staff(id),
 starts timestamptz NOT NULL,ends timestamptz NOT NULL CHECK(ends>starts),venue text NOT NULL,
 parent uuid REFERENCES auth_accounts(id),student uuid REFERENCES students(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'Open' CHECK(state IN ('Open','Booked','Completed','Cancelled')),
 revision integer NOT NULL DEFAULT 0,record bytea,
 CHECK((parent IS NULL)=(student IS NULL)),
 CHECK(state='Cancelled' OR (state='Open')=(parent IS NULL)),
 CHECK((state='Completed')=(record IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS lms_ptm_scope ON lms_parent_meetings
 (institution_id,campus_id,year_id,section,subject,starts);
CREATE INDEX IF NOT EXISTS lms_ptm_host ON lms_parent_meetings(institution_id,host,starts);
CREATE INDEX IF NOT EXISTS lms_ptm_parent ON lms_parent_meetings(institution_id,parent,starts) WHERE parent IS NOT NULL;
CREATE INDEX IF NOT EXISTS lms_ptm_child ON lms_parent_meetings(institution_id,student,starts) WHERE student IS NOT NULL;
