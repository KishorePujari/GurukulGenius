ALTER TABLE lms_parent_meetings
  ADD COLUMN IF NOT EXISTS check_at timestamptz,
  ADD COLUMN IF NOT EXISTS missed_at timestamptz,
  ADD COLUMN IF NOT EXISTS replaces uuid,
  ADD COLUMN IF NOT EXISTS milestones text[] NOT NULL DEFAULT '{}';
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='lms_parent_meetings'::regclass AND conname='ptm_replaces') THEN
    ALTER TABLE lms_parent_meetings ADD CONSTRAINT ptm_identity UNIQUE(institution_id,campus_id,year_id,section,subject,host,teacher,id);
    ALTER TABLE lms_parent_meetings ADD CONSTRAINT ptm_replaces FOREIGN KEY(institution_id,campus_id,year_id,section,subject,host,teacher,replaces)
      REFERENCES lms_parent_meetings(institution_id,campus_id,year_id,section,subject,host,teacher,id) ON DELETE CASCADE,
      ADD CONSTRAINT ptm_missed CHECK(missed_at IS NULL OR (state='Cancelled' AND student IS NOT NULL));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS ptm_due ON lms_parent_meetings(check_at,id) WHERE check_at IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ptm_replacement ON lms_parent_meetings(institution_id,replaces)
  WHERE replaces IS NOT NULL AND state IN ('Open','Booked','Completed');
CREATE OR REPLACE FUNCTION ptm_clock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state='Booked' THEN
    NEW.check_at:=NEW.starts-interval '24 hours';
    NEW.milestones:='{}';
  ELSIF NEW.state='Completed' OR NEW.missed_at IS NOT NULL THEN
    NEW.check_at:=now();
  ELSE NEW.check_at:=NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ptm_clock_change ON lms_parent_meetings;
CREATE TRIGGER ptm_clock_change BEFORE INSERT OR UPDATE OF state,starts ON lms_parent_meetings
  FOR EACH ROW EXECUTE FUNCTION ptm_clock();
UPDATE lms_parent_meetings SET check_at=starts-interval '24 hours'
 WHERE state='Booked' AND ends>now() AND check_at IS NULL AND milestones='{}';
UPDATE lms_parent_meetings SET check_at=now()
 WHERE state='Completed' AND check_at IS NULL AND milestones='{}';
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,default_enabled,default_user_editable)
VALUES ('PTM_REMINDER','Parent meeting updates','Appointments and commitment deadlines','LMS',true,true)
ON CONFLICT(notification_code) DO NOTHING;
