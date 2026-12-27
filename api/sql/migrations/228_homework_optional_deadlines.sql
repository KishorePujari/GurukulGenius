ALTER TABLE homework
  ALTER COLUMN due_at DROP NOT NULL,
  DROP CONSTRAINT homework_submission_mode_check,
  ADD CONSTRAINT homework_submission_mode_check
    CHECK (submission_mode IN ('PRACTICE','CLASSROOM','TEXT','FILE','BOTH','ANY'));
