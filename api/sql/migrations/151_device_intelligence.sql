CREATE TABLE IF NOT EXISTS ops_devices (
  institution_id uuid NOT NULL,
  campus_id uuid,
  reporter text NOT NULL,
  region text NOT NULL,
  platform text NOT NULL,
  maker text NOT NULL,
  os integer NOT NULL,
  build integer NOT NULL,
  issues text[] NOT NULL,
  seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id, reporter)
);
CREATE INDEX IF NOT EXISTS ops_devices_seen ON ops_devices(seen);
