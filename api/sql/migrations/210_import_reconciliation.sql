ALTER TABLE people_import_jobs
  ADD COLUMN updated_count integer NOT NULL DEFAULT 0 CHECK (updated_count >= 0),
  ADD COLUMN skipped_count integer NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
  ADD COLUMN conflict_count integer NOT NULL DEFAULT 0 CHECK (conflict_count >= 0);
CREATE INDEX people_student_match ON students(institution_id,upper(admission_number));
CREATE INDEX people_employee_match ON staff(institution_id,upper(employee_code));
