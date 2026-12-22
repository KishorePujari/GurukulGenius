ALTER TABLE admission_requests
  ADD COLUMN IF NOT EXISTS application_cipher bytea,
  ADD COLUMN IF NOT EXISTS assessment jsonb,
  ADD COLUMN IF NOT EXISTS checks jsonb,
  ADD COLUMN IF NOT EXISTS decision_reason text;
CREATE INDEX IF NOT EXISTS admission_stage_queue ON admission_requests(institution_id,campus_id,status,created_at DESC,id);
CREATE INDEX IF NOT EXISTS admission_owner_queue ON admission_requests(institution_id,campus_id,created_by,created_at DESC,id);
