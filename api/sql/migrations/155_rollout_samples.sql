ALTER TABLE ops_devices
  ADD COLUMN IF NOT EXISTS revision integer,
  ADD COLUMN IF NOT EXISTS exposed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS baseline text[],
  ADD COLUMN IF NOT EXISTS baseline_seen timestamptz;
CREATE INDEX IF NOT EXISTS ops_devices_rollout ON ops_devices(revision,seen)
  WHERE exposed;
