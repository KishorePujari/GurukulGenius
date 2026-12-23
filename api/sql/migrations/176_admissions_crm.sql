CREATE TABLE IF NOT EXISTS admission_crm_policy(
 institution_id uuid REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 automate boolean NOT NULL DEFAULT false, PRIMARY KEY(institution_id,campus_id)
);
CREATE TABLE IF NOT EXISTS admission_rotation(
 institution_id uuid REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid REFERENCES campuses ON DELETE CASCADE,
 profile_id uuid REFERENCES auth_profiles ON DELETE CASCADE,
 PRIMARY KEY(institution_id,campus_id,profile_id)
);
ALTER TABLE admission_requests
 ADD COLUMN IF NOT EXISTS advisor uuid REFERENCES auth_profiles ON DELETE SET NULL,
 ADD COLUMN IF NOT EXISTS callback timestamptz,
 ADD COLUMN IF NOT EXISTS crm_check timestamptz,
 ADD COLUMN IF NOT EXISTS reminded boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS escalated boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS waiting_since timestamptz;
CREATE INDEX IF NOT EXISTS admission_wake ON admission_requests(crm_check,id) WHERE crm_check IS NOT NULL;
CREATE INDEX IF NOT EXISTS admission_wait ON admission_requests(institution_id,campus_id,section_id,waiting_since,id) WHERE status='Waiting';
CREATE INDEX IF NOT EXISTS admission_advisor ON admission_requests(institution_id,campus_id,advisor,status);
CREATE TABLE IF NOT EXISTS admission_interactions(
 institution_id uuid NOT NULL, campus_id uuid NOT NULL,
 request_id uuid NOT NULL REFERENCES admission_requests ON DELETE CASCADE,
 actor uuid REFERENCES auth_profiles ON DELETE SET NULL,
 advisor uuid REFERENCES auth_profiles ON DELETE SET NULL,
 outcome text NOT NULL, note bytea, callback timestamptz,
 created timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS admission_interaction_log ON admission_interactions(institution_id,campus_id,request_id,created DESC);

CREATE OR REPLACE FUNCTION admission_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.status=OLD.status THEN RETURN NEW; END IF;
 NEW.waiting_since:=CASE WHEN NEW.status='Waiting' THEN now() END;
 NEW.callback:=CASE WHEN NEW.status IN ('Enquiry','Applied','Reserved','Qualified','Verified','Unsuccessful') THEN now()+interval '1 day' END;
 NEW.reminded:=false;
 NEW.escalated:=false;
 NEW.crm_check:=CASE WHEN NEW.status NOT IN ('Cancelled','Rejected','Admitted') THEN now() END;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS admission_schedule_change ON admission_requests;
CREATE TRIGGER admission_schedule_change BEFORE INSERT OR UPDATE OF status ON admission_requests
 FOR EACH ROW EXECUTE FUNCTION admission_schedule();

CREATE OR REPLACE FUNCTION admission_offer_clock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE admission_requests SET crm_check=now(),reminded=false,escalated=false,
 callback=CASE WHEN NEW.accepted IS NULL THEN greatest(now(),NEW.expires-interval '1 day') ELSE now() END
 WHERE institution_id=NEW.institution_id AND campus_id=NEW.campus_id AND id=NEW.request_id AND status='Verified';
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS admission_letter_change ON admission_intakes;
CREATE TRIGGER admission_letter_change AFTER UPDATE OF expires,accepted ON admission_intakes
 FOR EACH ROW EXECUTE FUNCTION admission_offer_clock();

UPDATE admission_requests SET crm_check=now(),waiting_since=CASE WHEN status='Waiting' THEN created_at END,
 callback=CASE WHEN status IN ('Enquiry','Applied','Reserved','Qualified','Verified','Unsuccessful') THEN now()+interval '1 day' END
 WHERE crm_check IS NULL AND callback IS NULL AND waiting_since IS NULL AND status NOT IN ('Cancelled','Rejected','Admitted');
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
 VALUES('ADMISSIONS_CRM','Admissions follow-ups','Callbacks and overdue application reminders','ADMISSIONS')
 ON CONFLICT(notification_code) DO NOTHING;
