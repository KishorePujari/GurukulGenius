-- 048_course_subject_and_section_assignment_roles.sql
-- Course->subject mapping + configurable section assignment roles (software + institution)
-- + normalized section staff assignments (subject-wise and role-wise).

CREATE TABLE IF NOT EXISTS institution_course_subject_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES institution_courses(id) ON DELETE CASCADE,
  institution_subject_id UUID NOT NULL REFERENCES institution_subjects(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, institution_subject_id)
);

CREATE INDEX IF NOT EXISTS idx_inst_course_subject_map_lookup
  ON institution_course_subject_map (institution_id, course_id, is_active, sort_order, updated_at DESC);

CREATE TABLE IF NOT EXISTS software_class_assignment_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_code TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role_type TEXT NOT NULL CHECK (role_type IN ('GENERAL', 'SUBJECT')),
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_software_class_assignment_roles_active
  ON software_class_assignment_roles (is_active, sort_order, role_code);

INSERT INTO software_class_assignment_roles
  (role_code, display_name, role_type, sort_order, is_active, created_at, updated_at)
VALUES
  ('PRIMARY_CLASS_TEACHER', 'Primary Class Teacher', 'GENERAL', 10, TRUE, NOW(), NOW()),
  ('SECONDARY_CLASS_TEACHER', 'Secondary Class Teacher', 'GENERAL', 20, TRUE, NOW(), NOW()),
  ('CLASS_COORDINATOR', 'Class Coordinator', 'GENERAL', 30, TRUE, NOW(), NOW()),
  ('SUBJECT_TEACHER', 'Subject Teacher', 'SUBJECT', 40, TRUE, NOW(), NOW())
ON CONFLICT (role_code) DO UPDATE
SET display_name = EXCLUDED.display_name,
    role_type = EXCLUDED.role_type,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

CREATE TABLE IF NOT EXISTS institution_class_assignment_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  software_role_id UUID NOT NULL REFERENCES software_class_assignment_roles(id) ON DELETE CASCADE,
  display_name_override TEXT,
  sort_order INT NOT NULL DEFAULT 100,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, software_role_id)
);

CREATE INDEX IF NOT EXISTS idx_inst_class_assignment_roles_lookup
  ON institution_class_assignment_roles (institution_id, is_enabled, is_active, sort_order, updated_at DESC);

INSERT INTO institution_class_assignment_roles
  (institution_id, software_role_id, display_name_override, sort_order, is_enabled, is_active, created_at, updated_at)
SELECT
  i.id,
  sr.id,
  NULL,
  sr.sort_order,
  TRUE,
  TRUE,
  NOW(),
  NOW()
FROM institutions i
CROSS JOIN software_class_assignment_roles sr
WHERE sr.is_active = TRUE
ON CONFLICT (institution_id, software_role_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS class_section_staff_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_course_section_id UUID NOT NULL REFERENCES campus_course_sections(id) ON DELETE CASCADE,
  software_role_id UUID NOT NULL REFERENCES software_class_assignment_roles(id) ON DELETE CASCADE,
  institution_subject_id UUID REFERENCES institution_subjects(id) ON DELETE SET NULL,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  valid_from DATE,
  valid_to DATE,
  remarks TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_class_section_staff_assign_lookup
  ON class_section_staff_assignments (institution_id, campus_course_section_id, is_active, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_class_section_staff_assign_active_slot
  ON class_section_staff_assignments (
    campus_course_section_id,
    software_role_id,
    COALESCE(institution_subject_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE is_active = TRUE;
