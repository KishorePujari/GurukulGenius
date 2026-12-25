-- Bounded published feeds for assigned sections and linked learners.
CREATE INDEX IF NOT EXISTS homework_offline_section_due
  ON homework (institution_id, campus_id, section_id, due_at, id)
  WHERE is_active AND status = 'PUBLISHED';
