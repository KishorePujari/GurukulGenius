CREATE TABLE IF NOT EXISTS routing_servers (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z0-9_-]{0,47}$'),
  region text NOT NULL CHECK (length(region) BETWEEN 1 AND 80),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (code <> 'LOCAL' OR enabled)
);
INSERT INTO routing_servers(code, region) VALUES ('LOCAL','Central')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS institution_routes (
  institution_id uuid PRIMARY KEY REFERENCES institutions(id) ON DELETE CASCADE,
  server_code text NOT NULL REFERENCES routing_servers(code),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS institution_routes_server_idx ON institution_routes(server_code);
