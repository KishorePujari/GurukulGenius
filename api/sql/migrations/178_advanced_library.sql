CREATE TABLE IF NOT EXISTS library_counts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 started timestamptz NOT NULL DEFAULT now(), started_by uuid NOT NULL REFERENCES auth_profiles,
 closed timestamptz, closed_by uuid REFERENCES auth_profiles,
 UNIQUE(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS library_one_count ON library_counts(institution_id,campus_id) WHERE closed IS NULL;
CREATE TABLE IF NOT EXISTS library_count_lines(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,session_id uuid NOT NULL,copy_id uuid NOT NULL,
 barcode text NOT NULL,title text NOT NULL,shelf text NOT NULL,expected text NOT NULL,
 observed text CHECK(observed IN ('Found','Damaged')),seen_at timestamptz,seen_by uuid REFERENCES auth_profiles,
 PRIMARY KEY(institution_id,campus_id,session_id,barcode),
 FOREIGN KEY(institution_id,campus_id,session_id) REFERENCES library_counts(institution_id,campus_id,id) ON DELETE CASCADE
);
ALTER TABLE library_loans ADD COLUMN IF NOT EXISTS remind_at timestamptz,
 ADD COLUMN IF NOT EXISTS reminder_stage text;
CREATE INDEX IF NOT EXISTS library_reminders ON library_loans(remind_at,id) WHERE remind_at IS NOT NULL;
CREATE OR REPLACE FUNCTION library_loan_clock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.state IS DISTINCT FROM NEW.state OR OLD.due IS DISTINCT FROM NEW.due THEN
   NEW.reminder_stage:=NULL;
   NEW.remind_at:=CASE WHEN NEW.state='Issued' THEN (NEW.due-1+time '09:00') AT TIME ZONE 'Asia/Kolkata'
     WHEN NEW.state='Waiting' THEN now() END;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS library_loan_schedule ON library_loans;
CREATE TRIGGER library_loan_schedule BEFORE INSERT OR UPDATE OF state,due ON library_loans
 FOR EACH ROW EXECUTE FUNCTION library_loan_clock();
UPDATE library_loans SET remind_at=CASE WHEN state='Waiting' THEN now()
 ELSE (due-1+time '09:00') AT TIME ZONE 'Asia/Kolkata' END
 WHERE state IN ('Issued','Waiting') AND reminder_stage IS NULL AND remind_at IS NULL;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
 VALUES('LIBRARY_REMINDER','Library reminders','Due dates, overdue books and reservation availability','LIBRARY_MANAGEMENT')
 ON CONFLICT(notification_code) DO NOTHING;
