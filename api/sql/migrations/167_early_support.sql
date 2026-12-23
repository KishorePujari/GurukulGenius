CREATE TABLE IF NOT EXISTS planning_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
  year_id uuid NOT NULL REFERENCES institution_academic_years ON DELETE CASCADE,
  section uuid NOT NULL REFERENCES campus_course_sections ON DELETE CASCADE,
  subject uuid NOT NULL REFERENCES institution_subjects ON DELETE CASCADE,
  student uuid NOT NULL REFERENCES students ON DELETE CASCADE,
  author uuid NOT NULL REFERENCES auth_profiles,
  day date NOT NULL,
  area text NOT NULL CHECK(area IN ('Participation','Collaboration','Self-regulation')),
  outcome text NOT NULL CHECK(outcome IN ('Independent','Needs support')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT observation_per_day UNIQUE(institution_id,campus_id,year_id,section,subject,day,student,area,author)
);
CREATE INDEX IF NOT EXISTS early_support_homework ON homework(institution_id,campus_id,section_id,subject_id,due_at)
  WHERE is_active AND status IN ('PUBLISHED','CLOSED');
