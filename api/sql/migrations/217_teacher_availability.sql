-- Recurring availability belongs to the staff member, not a timetable revision.
CREATE UNIQUE INDEX IF NOT EXISTS timetable_staff_scope ON staff(institution_id,id);
CREATE TABLE teacher_availability (
  institution_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  staff_id uuid NOT NULL,
  policy jsonb NOT NULL CHECK (jsonb_typeof(policy)='object'),
  version integer NOT NULL CHECK(version>0),
  updated_by uuid NOT NULL REFERENCES auth_profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(institution_id,campus_id,staff_id),
  FOREIGN KEY(institution_id,campus_id) REFERENCES campuses(institution_id,id) ON DELETE CASCADE,
  FOREIGN KEY(institution_id,staff_id) REFERENCES staff(institution_id,id) ON DELETE CASCADE
);
