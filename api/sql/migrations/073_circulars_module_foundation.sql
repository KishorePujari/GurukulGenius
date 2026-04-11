-- 073_circulars_module_foundation.sql
-- Core storage for Circulars + Notice Board actions/compliance.

BEGIN;

CREATE TABLE IF NOT EXISTS circulars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id),
  campus_id uuid NULL REFERENCES campuses(id),
  circular_code text NOT NULL,
  title text NOT NULL,
  content_text text NOT NULL DEFAULT '',
  content_html text NULL,
  circular_type text NOT NULL DEFAULT 'INFORMATION',
  priority_level text NOT NULL DEFAULT 'NORMAL',
  response_mode text NOT NULL DEFAULT 'NONE',
  due_at timestamptz NULL,
  requires_acknowledgement boolean NOT NULL DEFAULT false,
  requires_response boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'DRAFT',
  created_by uuid NULL,
  updated_by uuid NULL,
  is_active boolean NOT NULL DEFAULT true,
  soft_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_circulars_institution_code_active
  ON circulars(institution_id, circular_code)
  WHERE soft_deleted = false;

CREATE INDEX IF NOT EXISTS idx_circulars_institution_status_due
  ON circulars(institution_id, status, due_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS circular_audience (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  audience_type text NOT NULL DEFAULT 'ROLE',
  role_code text NULL,
  campus_id uuid NULL REFERENCES campuses(id),
  course_id uuid NULL REFERENCES institution_courses(id),
  section_id uuid NULL REFERENCES campus_course_sections(id),
  profile_id uuid NULL REFERENCES auth_profiles(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_circular_audience_circular
  ON circular_audience(circular_id);

CREATE TABLE IF NOT EXISTS circular_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_type text NULL,
  mime_type text NULL,
  file_url text NOT NULL,
  storage_provider text NULL,
  created_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS circular_acknowledgements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles(id),
  acked_at timestamptz NOT NULL DEFAULT now(),
  remarks text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(circular_id, profile_id)
);

CREATE TABLE IF NOT EXISTS circular_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id),
  circular_id uuid NULL REFERENCES circulars(id) ON DELETE CASCADE,
  action text NOT NULL,
  actor_profile_id uuid NULL REFERENCES auth_profiles(id),
  actor_role_code text NULL,
  meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_circular_audit_logs_institution_created
  ON circular_audit_logs(institution_id, created_at DESC);

COMMIT;
