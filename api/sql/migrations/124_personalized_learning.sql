ALTER TABLE lms_items DROP CONSTRAINT IF EXISTS lms_items_kind_check;
ALTER TABLE lms_items ADD CONSTRAINT lms_items_kind_check CHECK
  (kind IN ('Reading','Worksheet','Document','Video','Assessment','Practice','Diagnostic','Adaptive'));

-- Positions in the immutable published pool, in display order. NULL means the full test.
ALTER TABLE lms_results ADD COLUMN IF NOT EXISTS question_indices jsonb;
