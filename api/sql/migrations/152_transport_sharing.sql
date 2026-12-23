CREATE TABLE IF NOT EXISTS transport_sharing (
  session_id uuid PRIMARY KEY REFERENCES auth_sessions(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  route_id uuid NOT NULL,
  trip_id uuid NOT NULL,
  credential_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS transport_sharing_expiry ON transport_sharing(expires_at);
CREATE OR REPLACE FUNCTION transport_trip_closed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM transport_sharing WHERE institution_id=NEW.institution_id AND campus_id=NEW.campus_id AND trip_id=NEW.id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS transport_trip_end ON transport_trips;
CREATE TRIGGER transport_trip_end AFTER UPDATE OF ended ON transport_trips
  FOR EACH ROW WHEN (NEW.ended IS NOT NULL) EXECUTE FUNCTION transport_trip_closed();
CREATE OR REPLACE FUNCTION transport_profile_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.active_profile_id IS DISTINCT FROM OLD.active_profile_id THEN
    DELETE FROM transport_sharing WHERE session_id=OLD.id AND profile_id=OLD.active_profile_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS transport_profile_change ON auth_sessions;
CREATE TRIGGER transport_profile_change AFTER UPDATE OF active_profile_id ON auth_sessions
  FOR EACH ROW EXECUTE FUNCTION transport_profile_changed();
