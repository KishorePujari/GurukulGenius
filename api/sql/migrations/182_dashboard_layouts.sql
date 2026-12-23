CREATE TABLE dashboard_assignments (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id uuid REFERENCES campuses(id) ON DELETE CASCADE,
  role_code text NOT NULL REFERENCES roles(role_code),
  revision uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout jsonb NOT NULL CHECK(jsonb_typeof(layout)='object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX dashboard_school_role ON dashboard_assignments(institution_id,role_code) WHERE campus_id IS NULL;
CREATE UNIQUE INDEX dashboard_campus_role ON dashboard_assignments(institution_id,campus_id,role_code) WHERE campus_id IS NOT NULL;
CREATE TABLE dashboard_choices (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id uuid REFERENCES campuses(id) ON DELETE CASCADE,
  profile_id uuid PRIMARY KEY REFERENCES auth_profiles(id) ON DELETE CASCADE,
  role_code text NOT NULL REFERENCES roles(role_code),
  revision text NOT NULL,
  layout jsonb NOT NULL CHECK(jsonb_typeof(layout)='object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
