ALTER TABLE academic_schedules ADD COLUMN IF NOT EXISTS generator_settings jsonb
  CHECK (generator_settings IS NULL OR jsonb_typeof(generator_settings)='object');
