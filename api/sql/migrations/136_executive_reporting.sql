INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,sort_order)
VALUES ('EXECUTIVE_REPORT','Executive reports','Scheduled digests and target alerts','EXECUTIVE_DASHBOARD',110)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS executive_subscriptions(
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  cadence text NOT NULL CHECK(cadence IN ('off','daily','weekly')),
  hour smallint NOT NULL CHECK(hour BETWEEN 0 AND 23),
  weekday smallint NOT NULL CHECK(weekday BETWEEN 0 AND 6),
  alerts boolean NOT NULL,
  next_check timestamptz NOT NULL DEFAULT now(),
  last_digest date,
  last_check timestamptz,
  last_status text,
  states jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY(institution_id,profile_id)
);
CREATE INDEX IF NOT EXISTS executive_due ON executive_subscriptions(next_check)
 WHERE alerts OR cadence <> 'off';
