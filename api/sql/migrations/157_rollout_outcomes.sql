ALTER TABLE ops_devices
  ADD COLUMN IF NOT EXISTS succeeded boolean,
  ADD COLUMN IF NOT EXISTS outcome_seen timestamptz;
