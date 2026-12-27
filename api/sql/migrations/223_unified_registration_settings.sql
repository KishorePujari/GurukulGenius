-- Retain all existing student drafts, publications and revision numbers.
CREATE SEQUENCE registration_publication_seq AS integer;
SELECT setval('registration_publication_seq',coalesce(max(published_revision),0)+1,false)
FROM student_registration_designs;
CREATE UNIQUE INDEX registration_campus_scope ON campuses(institution_id,id);
ALTER TABLE student_registration_designs
  DROP CONSTRAINT student_registration_designs_pkey,
  ADD COLUMN registration_type text NOT NULL DEFAULT 'student' CHECK (registration_type IN ('student','employee')),
  ADD COLUMN campus_id uuid,
  ADD COLUMN publication_id integer NOT NULL DEFAULT 0,
  ADD FOREIGN KEY (institution_id,campus_id) REFERENCES campuses(institution_id,id) ON DELETE CASCADE;
UPDATE student_registration_designs SET publication_id=published_revision;
CREATE UNIQUE INDEX registration_school_design ON student_registration_designs(institution_id,registration_type) WHERE campus_id IS NULL;
CREATE UNIQUE INDEX registration_campus_design ON student_registration_designs(institution_id,registration_type,campus_id) WHERE campus_id IS NOT NULL;

CREATE TABLE employee_registration_answers (
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid,
  staff_id uuid PRIMARY KEY REFERENCES staff ON DELETE CASCADE,
  revision integer NOT NULL,
  answers_cipher bytea NOT NULL,
  FOREIGN KEY (institution_id,campus_id) REFERENCES campuses(institution_id,id) ON DELETE CASCADE
);
