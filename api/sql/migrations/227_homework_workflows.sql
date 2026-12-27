-- Whole section is the legacy audience. Empty arrays are never a valid audience.
ALTER TABLE homework
  ADD COLUMN recipients uuid[] CHECK (cardinality(recipients) BETWEEN 1 AND 500),
  ADD COLUMN submission_mode text NOT NULL DEFAULT 'CLASSROOM' CHECK (submission_mode IN ('CLASSROOM','TEXT','FILE','BOTH','ANY')),
  ADD COLUMN publish_at timestamptz,
  ADD COLUMN pending_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN revision integer NOT NULL DEFAULT 1;
CREATE INDEX homework_scheduled ON homework(publish_at) WHERE is_active AND status='DRAFT' AND NOT pending_approval;
CREATE TABLE homework_settings(
  institution_id uuid PRIMARY KEY REFERENCES institutions ON DELETE CASCADE,
  settings jsonb NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE homework_revisions(
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL, homework_id uuid NOT NULL REFERENCES homework ON DELETE CASCADE,
  revision integer NOT NULL, previous jsonb NOT NULL, changed_by uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(institution_id,homework_id,revision)
);
ALTER TABLE homework_submissions ADD COLUMN submitted_by uuid,
  ADD COLUMN classroom boolean NOT NULL DEFAULT false;
ALTER TABLE homework_evaluations ADD COLUMN outcome text CHECK(outcome IN ('Reviewed','Completed','Incomplete','Resubmit'));
CREATE INDEX homework_attempts_latest ON homework_submissions(homework_id,student_id,attempt_number DESC) WHERE is_active;
CREATE TABLE homework_groups(
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL, section_id uuid NOT NULL REFERENCES campus_course_sections ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles ON DELETE CASCADE,
  name text NOT NULL, students uuid[] NOT NULL CHECK(cardinality(students) BETWEEN 1 AND 500),
  PRIMARY KEY(institution_id,campus_id,section_id,profile_id,name)
);
CREATE UNIQUE INDEX homework_auto_reminder ON homework_reminders(homework_id,reminder_type)
  WHERE channel_code='MVP24' AND is_active;
CREATE VIEW homework_roster AS
 SELECT DISTINCT d.institution_id,d.campus_id,d.campus_course_section_id AS section_id,
   d.course_id,d.academic_year_id,s.id AS student_id,s.full_name
 FROM student_academic_details d JOIN students s ON s.id=d.student_id AND s.institution_id=d.institution_id AND s.campus_id=d.campus_id
 WHERE s.is_active AND NOT s.soft_deleted AND d.is_active AND d.is_current;
CREATE VIEW homework_audience AS
 SELECT h.id AS homework_id,r.* FROM homework h JOIN homework_roster r
 ON r.institution_id=h.institution_id AND r.campus_id=h.campus_id AND r.section_id=h.section_id
 AND r.course_id=h.course_id AND (h.academic_year_id IS NULL OR h.academic_year_id=r.academic_year_id)
 AND (h.recipients IS NULL OR r.student_id=ANY(h.recipients)) WHERE h.is_active;
