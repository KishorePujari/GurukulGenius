INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('lms.portfolio.view','View development portfolios','ACADEMICS'),
 ('lms.portfolio.manage','Record and publish portfolio entries','ACADEMICS') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LMS' AND p.permission_code IN ('lms.portfolio.view','lms.portfolio.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL','TEACHER')
 AND p.permission_code IN ('lms.portfolio.view','lms.portfolio.manage'))
 OR (r.role_code IN ('STUDENT','PARENT') AND p.permission_code='lms.portfolio.view') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS lms_portfolio_entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 year_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 section uuid NOT NULL REFERENCES campus_course_sections(id),subject uuid NOT NULL REFERENCES institution_subjects(id),
 student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 author uuid NOT NULL REFERENCES auth_profiles(id),occurred date NOT NULL,
 category text NOT NULL CHECK(category IN ('Achievement','Extracurricular','Certificate','Skill','Behaviour')),
 state text NOT NULL DEFAULT 'Draft' CHECK(state IN ('Draft','Published','Archived')),
 details bytea NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lms_portfolio_student ON lms_portfolio_entries
 (institution_id,campus_id,year_id,section,student,subject,occurred DESC) WHERE state<>'Archived';
