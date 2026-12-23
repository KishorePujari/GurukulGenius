CREATE TABLE IF NOT EXISTS intervention_home (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
  section uuid NOT NULL,subject uuid NOT NULL,student uuid NOT NULL,plan uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('ack','feedback','practice','request')),
  actor uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
  note bytea,due date,finished_by uuid REFERENCES auth_profiles,finished_at timestamptz,withdrawn boolean NOT NULL DEFAULT false,
  next_check timestamptz,
  CHECK((kind IN ('feedback','practice'))=(note IS NOT NULL)),
  CHECK((kind IN ('practice','request'))=(due IS NOT NULL)),
  CHECK(next_check IS NULL OR (due IS NOT NULL AND finished_at IS NULL)),
  CHECK((finished_by IS NULL)=(finished_at IS NULL)),
  CHECK(finished_at IS NULL OR kind='practice'),
  CHECK(NOT withdrawn OR finished_at IS NOT NULL),
  FOREIGN KEY(institution_id,campus_id,year_id,section,subject,student,plan)
    REFERENCES planning_interventions(institution_id,campus_id,year_id,section,subject,student,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS intervention_home_ack ON intervention_home(institution_id,plan,actor) WHERE kind='ack';
CREATE INDEX IF NOT EXISTS intervention_home_plan ON intervention_home(institution_id,plan,kind);
CREATE INDEX IF NOT EXISTS intervention_home_checks ON intervention_home(next_check,institution_id,plan) WHERE next_check IS NOT NULL;
