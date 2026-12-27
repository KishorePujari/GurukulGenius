ALTER TABLE attendance_policies
  ADD COLUMN late_after time,
  ADD COLUMN notify_parent_on_late boolean NOT NULL DEFAULT false;

-- Legacy registers remain eligible for the scheduled absence scenario.
ALTER TABLE attendance_sessions
  ADD COLUMN alerts_managed boolean NOT NULL DEFAULT false,
  ADD COLUMN subject_id uuid REFERENCES institution_subjects(id) ON DELETE SET NULL;

CREATE TABLE attendance_parent_alerts (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attendance_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('ABSENT','LATE')),
  PRIMARY KEY (institution_id,campus_id,attendance_date,student_id,status)
);

UPDATE notification_catalog SET description='Absence and late arrival alerts for parents'
WHERE notification_code='STUDENT_ABSENT_ALERT';
