CREATE TABLE IF NOT EXISTS compatibility_checks (
  version integer PRIMARY KEY REFERENCES compatibility_revisions(version),
  feature text NOT NULL,
  samples integer NOT NULL,
  failures integer NOT NULL,
  state text NOT NULL CHECK(state IN ('collecting','healthy','warning','rolled_back','expired')),
  breached_at timestamptz,
  checked_at timestamptz NOT NULL DEFAULT now()
);
