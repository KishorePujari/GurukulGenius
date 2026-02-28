-- 016_master_catalogs.sql
-- Adds master catalog tables used by dedicated pages:
-- Boards, Departments, Designations, Subjects, Qualifications, Roles.

CREATE TABLE IF NOT EXISTS academic_boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  board_code TEXT NOT NULL,
  board_name TEXT NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, board_code),
  UNIQUE (institution_id, board_name)
);

CREATE INDEX IF NOT EXISTS idx_academic_boards_inst_active
  ON academic_boards (institution_id, is_active, sort_order, board_name);

CREATE TABLE IF NOT EXISTS product_departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT UNIQUE NOT NULL,
  department_name TEXT UNIQUE NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_departments_active
  ON product_departments (is_active, sort_order, department_name);

CREATE TABLE IF NOT EXISTS product_designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  designation_code TEXT UNIQUE NOT NULL,
  designation_name TEXT UNIQUE NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_designations_active
  ON product_designations (is_active, sort_order, designation_name);

CREATE TABLE IF NOT EXISTS product_designation_default_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  designation_id UUID NOT NULL REFERENCES product_designations(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (designation_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_prod_desig_default_roles
  ON product_designation_default_roles (designation_id, role_id, is_active);

CREATE TABLE IF NOT EXISTS institution_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  subject_name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, subject_name)
);

CREATE INDEX IF NOT EXISTS idx_institution_subjects_active
  ON institution_subjects (institution_id, is_active, sort_order, subject_name);

CREATE TABLE IF NOT EXISTS institution_qualifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  qualification_level TEXT NOT NULL DEFAULT 'OTHER'
    CHECK (qualification_level IN ('GRADUATE', 'POST_GRADUATE', 'DIPLOMA', 'DOCTORATE', 'OTHER')),
  qualification_name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, qualification_level, qualification_name)
);

CREATE INDEX IF NOT EXISTS idx_institution_qualifications_active
  ON institution_qualifications (institution_id, qualification_level, is_active, sort_order, qualification_name);
