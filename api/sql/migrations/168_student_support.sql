ALTER TABLE planning_interventions
  ADD COLUMN IF NOT EXISTS counsellor uuid REFERENCES staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS next_followup date,
  ADD COLUMN IF NOT EXISTS escalated_at timestamptz;
CREATE INDEX IF NOT EXISTS support_by_owner ON planning_interventions
  (institution_id,campus_id,year_id,counsellor,closed_at,next_followup);
CREATE TABLE IF NOT EXISTS planning_support_events (
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
  section uuid NOT NULL,subject uuid NOT NULL,student uuid NOT NULL,plan uuid NOT NULL,
  revision int NOT NULL,actor uuid NOT NULL REFERENCES auth_profiles,
  operation text NOT NULL CHECK(operation IN ('assign','schedule','followup','escalate','clear')),
  owner uuid REFERENCES staff(id) ON DELETE SET NULL,
  due date,note bytea NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(institution_id,plan,revision),
  FOREIGN KEY(institution_id,campus_id,year_id,section,subject,student,plan)
    REFERENCES planning_interventions(institution_id,campus_id,year_id,section,subject,student,id) ON DELETE CASCADE
);
