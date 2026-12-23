ALTER TABLE lms_parent_meetings
  ADD COLUMN IF NOT EXISTS plan uuid,
  ADD COLUMN IF NOT EXISTS invited uuid,
  ADD COLUMN IF NOT EXISTS agreed_at timestamptz;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='lms_parent_meetings'::regclass AND conname='ptm_plan_scope') THEN
    ALTER TABLE lms_parent_meetings
      ADD CONSTRAINT ptm_plan_scope FOREIGN KEY(institution_id,campus_id,year_id,section,subject,invited,plan)
        REFERENCES planning_interventions(institution_id,campus_id,year_id,section,subject,student,id) ON DELETE CASCADE,
      ADD CONSTRAINT ptm_private CHECK ((plan IS NULL)=(invited IS NULL) AND (invited IS NULL OR student IS NULL OR invited=student)),
      ADD CONSTRAINT ptm_agreement CHECK (agreed_at IS NULL OR (plan IS NOT NULL AND state='Completed'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS ptm_intervention ON lms_parent_meetings(institution_id,plan,state,starts) WHERE plan IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ptm_one_booking ON lms_parent_meetings(institution_id,plan) WHERE plan IS NOT NULL AND state='Booked';
