-- Central control plane. A null rule institution means all schools.
CREATE TABLE IF NOT EXISTS compatibility_revisions (
  version integer PRIMARY KEY CHECK(version>0),
  policy text NOT NULL,
  signature text NOT NULL,
  reason text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now()
);
