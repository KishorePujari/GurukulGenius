-- 067_homework_module_foundation.sql
-- Homework module foundation: data model + permissions + capability onboarding.

BEGIN;

CREATE TABLE IF NOT EXISTS homework (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  course_id UUID NOT NULL REFERENCES institution_courses(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES campus_course_sections(id) ON DELETE RESTRICT,
  subject_id UUID REFERENCES institution_subjects(id) ON DELETE SET NULL,
  academic_year_id UUID REFERENCES institution_academic_years(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  assignment_type TEXT NOT NULL DEFAULT 'WRITTEN'
    CHECK (assignment_type IN ('WRITTEN', 'WORKSHEET', 'PROJECT', 'QUIZ', 'PRACTICAL', 'READING', 'CUSTOM')),
  difficulty_level TEXT NOT NULL DEFAULT 'MEDIUM'
    CHECK (difficulty_level IN ('LOW', 'MEDIUM', 'HIGH')),
  estimated_time_minutes INTEGER NOT NULL DEFAULT 0
    CHECK (estimated_time_minutes >= 0 AND estimated_time_minutes <= 1440),
  max_marks NUMERIC(8,2) CHECK (max_marks IS NULL OR (max_marks >= 0 AND max_marks <= 1000)),
  assigned_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  assigned_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_at TIMESTAMPTZ NOT NULL,
  allow_resubmission BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'PUBLISHED'
    CHECK (status IN ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_homework_list
  ON homework (institution_id, campus_id, course_id, section_id, due_at DESC, updated_at DESC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_homework_subject_status
  ON homework (institution_id, subject_id, status, due_at DESC)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS homework_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  file_key TEXT,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  file_size_bytes BIGINT,
  checksum_sha256 TEXT,
  storage_provider TEXT,
  bucket_name TEXT,
  version_id TEXT,
  file_url TEXT,
  file_type TEXT DEFAULT 'GENERAL',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_homework_attachments_homework
  ON homework_attachments (homework_id, is_active, updated_at DESC);

CREATE TABLE IF NOT EXISTS homework_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  submission_type TEXT NOT NULL DEFAULT 'FILE'
    CHECK (submission_type IN ('FILE', 'TEXT', 'BOTH')),
  submission_file_key TEXT,
  submission_file_name TEXT,
  submission_mime_type TEXT,
  submission_file_size_bytes BIGINT,
  submission_storage_provider TEXT,
  submission_bucket_name TEXT,
  submission_version_id TEXT,
  submission_file_url TEXT,
  text_answer TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  status TEXT NOT NULL DEFAULT 'SUBMITTED'
    CHECK (status IN ('SUBMITTED', 'RESUBMITTED', 'EVALUATED', 'REJECTED')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (homework_id, student_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_homework_submissions_homework
  ON homework_submissions (homework_id, student_id, status, submitted_at DESC)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS homework_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES homework_submissions(id) ON DELETE CASCADE,
  evaluated_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  marks_obtained NUMERIC(8,2),
  feedback_text TEXT,
  feedback_audio_url TEXT,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_homework_evaluations_submission
  ON homework_evaluations (submission_id, evaluated_at DESC)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS homework_read_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (homework_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_homework_read_log_homework
  ON homework_read_log (homework_id, read_at DESC);

CREATE TABLE IF NOT EXISTS homework_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('BEFORE', 'AFTER')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'CANCELLED')),
  channel_code TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_homework_reminders_due
  ON homework_reminders (status, scheduled_at ASC)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS homework_ai_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL UNIQUE REFERENCES homework(id) ON DELETE CASCADE,
  ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  difficulty_auto_assigned BOOLEAN NOT NULL DEFAULT FALSE,
  ai_tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO rbac_permissions
  (permission_code, permission_name, module_code, is_active, created_at, updated_at)
VALUES
  ('homework.view', 'View Homework', 'HOMEWORK', TRUE, NOW(), NOW()),
  ('homework.create', 'Create Homework', 'HOMEWORK', TRUE, NOW(), NOW()),
  ('homework.submit', 'Submit Homework', 'HOMEWORK', TRUE, NOW(), NOW()),
  ('homework.evaluate', 'Evaluate Homework', 'HOMEWORK', TRUE, NOW(), NOW()),
  ('homework.analytics', 'Homework Analytics', 'HOMEWORK', TRUE, NOW(), NOW())
ON CONFLICT (permission_code) DO UPDATE
SET permission_name = EXCLUDED.permission_name,
    module_code = EXCLUDED.module_code,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

WITH role_permission_map(role_code, permission_code) AS (
  VALUES
    ('COMPANY_CEO', 'homework.view'),
    ('COMPANY_CEO', 'homework.create'),
    ('COMPANY_CEO', 'homework.submit'),
    ('COMPANY_CEO', 'homework.evaluate'),
    ('COMPANY_CEO', 'homework.analytics'),
    ('COMPANY_ASSOCIATE', 'homework.view'),
    ('COMPANY_ASSOCIATE', 'homework.create'),
    ('COMPANY_ASSOCIATE', 'homework.submit'),
    ('COMPANY_ASSOCIATE', 'homework.evaluate'),
    ('COMPANY_ASSOCIATE', 'homework.analytics'),
    ('CHAIRMAN_FOUNDER', 'homework.view'),
    ('CHAIRMAN_FOUNDER', 'homework.create'),
    ('CHAIRMAN_FOUNDER', 'homework.submit'),
    ('CHAIRMAN_FOUNDER', 'homework.evaluate'),
    ('CHAIRMAN_FOUNDER', 'homework.analytics'),
    ('SUPER_ADMIN', 'homework.view'),
    ('SUPER_ADMIN', 'homework.create'),
    ('SUPER_ADMIN', 'homework.submit'),
    ('SUPER_ADMIN', 'homework.evaluate'),
    ('SUPER_ADMIN', 'homework.analytics'),
    ('CAMPUS_ADMIN', 'homework.view'),
    ('CAMPUS_ADMIN', 'homework.create'),
    ('CAMPUS_ADMIN', 'homework.submit'),
    ('CAMPUS_ADMIN', 'homework.evaluate'),
    ('CAMPUS_ADMIN', 'homework.analytics'),
    ('PRINCIPAL', 'homework.view'),
    ('PRINCIPAL', 'homework.create'),
    ('PRINCIPAL', 'homework.submit'),
    ('PRINCIPAL', 'homework.evaluate'),
    ('PRINCIPAL', 'homework.analytics'),
    ('TEACHER', 'homework.view'),
    ('TEACHER', 'homework.create'),
    ('TEACHER', 'homework.evaluate'),
    ('STUDENT', 'homework.view'),
    ('STUDENT', 'homework.submit'),
    ('PARENT', 'homework.view')
)
INSERT INTO rbac_role_permissions (role_id, permission_id, is_active, created_at, updated_at)
SELECT r.id, p.id, TRUE, NOW(), NOW()
FROM role_permission_map rpm
JOIN roles r
  ON r.role_code = rpm.role_code
 AND r.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = rpm.permission_code
 AND p.is_active = TRUE
ON CONFLICT (role_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();

INSERT INTO product_capabilities
  (feature_code, feature_name, module_code, description, allow_institution_override, default_config_json, sort_order, is_active, created_at, updated_at)
VALUES
  ('HOMEWORK', 'Homework', 'ACADEMICS', 'Create, publish, submit and evaluate homework with analytics', TRUE, '{}'::jsonb, 235, TRUE, NOW(), NOW())
ON CONFLICT (feature_code) DO UPDATE
  SET feature_name = EXCLUDED.feature_name,
      module_code = EXCLUDED.module_code,
      description = EXCLUDED.description,
      allow_institution_override = EXCLUDED.allow_institution_override,
      default_config_json = EXCLUDED.default_config_json,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

UPDATE feature_flags
SET is_enabled = TRUE,
    config_json = '{}'::jsonb,
    updated_at = NOW()
WHERE feature_code = 'HOMEWORK'
  AND scope_type = 'PRODUCT'
  AND scope_ref_id IS NULL;

INSERT INTO feature_flags
  (feature_code, scope_type, scope_ref_id, is_enabled, config_json, created_at, updated_at)
SELECT
  'HOMEWORK',
  'PRODUCT',
  NULL,
  TRUE,
  '{}'::jsonb,
  NOW(),
  NOW()
WHERE NOT EXISTS (
  SELECT 1
  FROM feature_flags f
  WHERE f.feature_code = 'HOMEWORK'
    AND f.scope_type = 'PRODUCT'
    AND f.scope_ref_id IS NULL
);

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('HOMEWORK', 'homework.view'),
    ('HOMEWORK', 'homework.create'),
    ('HOMEWORK', 'homework.submit'),
    ('HOMEWORK', 'homework.evaluate'),
    ('HOMEWORK', 'homework.analytics')
),
resolved AS (
  SELECT
    c.id AS capability_id,
    p.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities c
    ON c.feature_code = wm.feature_code
   AND c.is_active = TRUE
  JOIN rbac_permissions p
    ON p.permission_code = wm.permission_code
   AND p.is_active = TRUE
)
UPDATE capability_permission_map m
SET is_active = TRUE,
    updated_at = NOW()
FROM resolved r
WHERE m.capability_id = r.capability_id
  AND m.permission_id = r.permission_id;

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('HOMEWORK', 'homework.view'),
    ('HOMEWORK', 'homework.create'),
    ('HOMEWORK', 'homework.submit'),
    ('HOMEWORK', 'homework.evaluate'),
    ('HOMEWORK', 'homework.analytics')
),
resolved AS (
  SELECT
    c.id AS capability_id,
    p.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities c
    ON c.feature_code = wm.feature_code
   AND c.is_active = TRUE
  JOIN rbac_permissions p
    ON p.permission_code = wm.permission_code
   AND p.is_active = TRUE
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT
  r.capability_id,
  r.permission_id,
  TRUE,
  NOW(),
  NOW()
FROM resolved r
WHERE NOT EXISTS (
  SELECT 1
  FROM capability_permission_map m
  WHERE m.capability_id = r.capability_id
    AND m.permission_id = r.permission_id
);

COMMIT;
