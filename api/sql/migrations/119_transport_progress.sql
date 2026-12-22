CREATE TABLE IF NOT EXISTS transport_stop_events (
  institution_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  trip_id uuid NOT NULL,
  stop_name text NOT NULL,
  actor uuid NOT NULL REFERENCES auth_profiles(id),
  recorded timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(institution_id,campus_id,trip_id,stop_name),
  FOREIGN KEY(institution_id,campus_id,trip_id)
    REFERENCES transport_trips(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS transport_child_timeline
  ON transport_events(institution_id,campus_id,student_id,recorded DESC);
