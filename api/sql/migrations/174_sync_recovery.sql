CREATE TABLE IF NOT EXISTS sync_recovery_outbox (
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  device_id uuid NOT NULL REFERENCES notification_device_tokens ON DELETE CASCADE,
  region text NOT NULL,
  incident_at timestamptz NOT NULL,
  due timestamptz NOT NULL DEFAULT now(),
  attempts int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed','expired')),
  PRIMARY KEY(institution_id,device_id)
);
CREATE INDEX IF NOT EXISTS sync_recovery_due ON sync_recovery_outbox(region,due) WHERE status='pending';
CREATE INDEX IF NOT EXISTS sync_recovery_devices ON notification_device_tokens(institution_id,id)
  WHERE is_active AND device_meta_json->>'syncRecovery'='1' AND platform IN ('ANDROID','IOS');
