-- Platform telemetry contains no institution records or request identifiers.
CREATE TABLE IF NOT EXISTS ops_heartbeat (
 region text NOT NULL, job text NOT NULL, seen timestamptz NOT NULL DEFAULT now(),
 healthy boolean NOT NULL, elapsed integer NOT NULL, failures bigint NOT NULL DEFAULT 0,
 last_failure timestamptz, PRIMARY KEY(region,job)
);
CREATE TABLE IF NOT EXISTS ops_samples (
 region text NOT NULL, recorded timestamptz NOT NULL DEFAULT now(),
 histogram jsonb NOT NULL, errors jsonb NOT NULL, rss_mb integer NOT NULL
);
CREATE INDEX IF NOT EXISTS ops_samples_time ON ops_samples(recorded,region);
CREATE TABLE IF NOT EXISTS ops_checks (
 region text PRIMARY KEY, checked timestamptz NOT NULL DEFAULT now(),
 db_ms integer, backlog integer
);
CREATE TABLE IF NOT EXISTS ops_incidents (
 id bigserial PRIMARY KEY, region text NOT NULL, problem text NOT NULL,
 opened timestamptz NOT NULL DEFAULT now(), resolved timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS ops_active ON ops_incidents(region,problem) WHERE resolved IS NULL;
CREATE TABLE IF NOT EXISTS ops_alerts (
 id bigserial PRIMARY KEY, incident bigint NOT NULL REFERENCES ops_incidents ON DELETE CASCADE,
 phase text NOT NULL CHECK(phase IN ('opened','resolved')), attempts integer NOT NULL DEFAULT 0,
 due timestamptz NOT NULL DEFAULT now(), delivered timestamptz, UNIQUE(incident,phase)
);
CREATE INDEX IF NOT EXISTS ops_alerts_pending ON ops_alerts(due) WHERE delivered IS NULL;
CREATE INDEX IF NOT EXISTS ops_notification_due ON notifications(next_retry_at,scheduled_at) WHERE status IN ('QUEUED','PENDING');
CREATE INDEX IF NOT EXISTS ops_delivery_due ON notification_delivery_queue(next_attempt_at) WHERE status='PENDING';
