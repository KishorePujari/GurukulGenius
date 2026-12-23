ALTER TABLE ops_devices ADD COLUMN IF NOT EXISTS recovery_id uuid;
CREATE INDEX IF NOT EXISTS ops_devices_recovery ON ops_devices(revision,recovery_id,seen)
  WHERE recovery_id IS NOT NULL;
