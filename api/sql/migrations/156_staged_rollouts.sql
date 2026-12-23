ALTER TABLE compatibility_checks
  ADD COLUMN IF NOT EXISTS stable_since timestamptz,
  ADD COLUMN IF NOT EXISTS progression jsonb;

CREATE TABLE IF NOT EXISTS compatibility_stops (
  version integer PRIMARY KEY REFERENCES compatibility_revisions(version),
  stopped_at timestamptz NOT NULL DEFAULT now()
);
