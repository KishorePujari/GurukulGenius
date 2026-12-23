CREATE TABLE IF NOT EXISTS mobile_release_policies (
  version integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform text NOT NULL CHECK (platform IN ('android','ios')),
  app_id text NOT NULL,
  institution_id uuid REFERENCES institutions(id) ON DELETE RESTRICT,
  minimum integer NOT NULL CHECK(minimum>0),
  latest integer NOT NULL CHECK(latest>=minimum),
  percent integer NOT NULL CHECK(percent BETWEEN 0 AND 100),
  store_id text,
  enabled boolean NOT NULL,
  reason text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mobile_release_lookup
  ON mobile_release_policies(platform,app_id,institution_id,version DESC);
