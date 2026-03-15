BEGIN;

ALTER TABLE student_leave_requests
  ADD COLUMN IF NOT EXISTS attachment_path TEXT,
  ADD COLUMN IF NOT EXISTS attachment_file_name TEXT;

COMMIT;

