INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('lms.events.view','View school events','ACADEMICS'),
 ('lms.events.manage','Organize events and record results','ACADEMICS'),
 ('lms.events.register','Register and respond to events','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code LIKE 'lms.events.%' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL','TEACHER')
 AND p.permission_code IN ('lms.events.view','lms.events.manage'))
 OR (r.role_code IN ('PARENT','STUDENT') AND p.permission_code IN ('lms.events.view','lms.events.register'))
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS lms_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 section uuid NOT NULL REFERENCES campus_course_sections(id),subject uuid NOT NULL REFERENCES institution_subjects(id),
 author uuid NOT NULL REFERENCES auth_profiles(id),kind text NOT NULL CHECK(kind IN ('Competition','Sports','Cultural','Activity')),
 title text NOT NULL,description text NOT NULL,venue text NOT NULL,day date NOT NULL,
 start_time time NOT NULL,deadline date NOT NULL CHECK(deadline<=day),
 capacity integer NOT NULL CHECK(capacity>0),consent boolean NOT NULL,
 state text NOT NULL DEFAULT 'Draft' CHECK(state IN ('Draft','Published','Cancelled')),
 UNIQUE(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS lms_event_dates ON lms_events(institution_id,campus_id,year_id,section,day,subject);
CREATE TABLE IF NOT EXISTS lms_event_registrations(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,event uuid NOT NULL,
 student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 status text NOT NULL CHECK(status IN ('Pending','Registered','Declined','Withdrawn')),
 revision integer NOT NULL,actor uuid NOT NULL REFERENCES auth_profiles(id),
 consent_by uuid REFERENCES auth_profiles(id),consent_at timestamptz,
 attended boolean,award bytea,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,event,student),
 FOREIGN KEY(institution_id,campus_id,event) REFERENCES lms_events(institution_id,campus_id,id) ON DELETE CASCADE,
 CHECK(attended IS NULL OR status='Registered'),CHECK(award IS NULL OR attended IS TRUE)
);
ALTER TABLE lms_portfolio_entries ADD COLUMN IF NOT EXISTS source_event uuid REFERENCES lms_events(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS lms_portfolio_event_once
 ON lms_portfolio_entries(institution_id,campus_id,source_event,student,category)
 WHERE source_event IS NOT NULL AND state='Published';
