CREATE TABLE IF NOT EXISTS student_year_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth_profiles,
  source_section uuid NOT NULL REFERENCES campus_course_sections,
  source_label text NOT NULL,
  target_year uuid REFERENCES institution_academic_years,
  target_label text,
  decisions jsonb NOT NULL CHECK(jsonb_array_length(decisions) BETWEEN 1 AND 200),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  committed_at timestamptz
);
CREATE INDEX IF NOT EXISTS student_year_history ON student_year_batches
  (institution_id,campus_id,committed_at DESC) WHERE committed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS student_year_previews ON student_year_batches
  (institution_id,campus_id,created_at) WHERE committed_at IS NULL;
