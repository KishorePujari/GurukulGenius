ALTER TABLE planning_support_events ALTER COLUMN actor DROP NOT NULL;
ALTER TABLE planning_interventions
  ADD COLUMN IF NOT EXISTS support_check timestamptz,
  ADD COLUMN IF NOT EXISTS support_milestone text,
  ADD COLUMN IF NOT EXISTS support_notified boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS support_worker_due ON planning_interventions(support_check,id)
  WHERE closed_at IS NULL AND support_check IS NOT NULL;

CREATE OR REPLACE FUNCTION schedule_support_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.next_followup IS DISTINCT FROM OLD.next_followup OR NEW.counsellor IS DISTINCT FROM OLD.counsellor THEN
    NEW.support_milestone := NULL;
    NEW.support_check := now();
  END IF;
  IF NEW.escalated_at IS DISTINCT FROM OLD.escalated_at THEN
    NEW.support_notified := false;
    IF NEW.escalated_at IS NOT NULL THEN
      NEW.support_check := now();
    ELSIF NEW.next_followup <= (now() AT TIME ZONE 'Asia/Kolkata')::date - 1 THEN
      NEW.support_milestone := 'overdue';
      NEW.support_check := NULL;
    END IF;
  END IF;
  IF NEW.closed_at IS NOT NULL THEN NEW.support_check := NULL; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS support_schedule_change ON planning_interventions;
CREATE TRIGGER support_schedule_change BEFORE UPDATE OF counsellor,next_followup,escalated_at,closed_at
  ON planning_interventions FOR EACH ROW EXECUTE FUNCTION schedule_support_check();

UPDATE planning_interventions SET support_check=now()
  WHERE closed_at IS NULL AND support_check IS NULL AND support_milestone IS NULL
    AND (next_followup IS NOT NULL OR escalated_at IS NOT NULL);
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
VALUES ('SUPPORT_FOLLOWUP','Student support follow-ups','Assignment and follow-up reminders','ACADEMIC_PLANNING'),
       ('SUPPORT_ESCALATION','Student support escalations','Management review requested','ACADEMIC_PLANNING')
ON CONFLICT(notification_code) DO NOTHING;
