ALTER TABLE auth_sessions
  ADD COLUMN installation_hash text,
  ADD COLUMN mobile_platform text,
  ADD CONSTRAINT session_installation_pair CHECK (
    (installation_hash IS NULL AND mobile_platform IS NULL) OR
    (installation_hash IS NOT NULL AND installation_hash ~ '^[0-9a-f]{64}$'
      AND mobile_platform IS NOT NULL AND mobile_platform IN ('Android','iOS')));
CREATE INDEX session_installation_active ON auth_sessions(installation_hash,active_profile_id)
  WHERE installation_hash IS NOT NULL AND revoked_at IS NULL;

CREATE TABLE mobile_installations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  installation_hash text NOT NULL,
  platform text NOT NULL,
  last_profile_id uuid REFERENCES auth_profiles(id) ON DELETE SET NULL,
  last_verified_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE(institution_id,installation_hash)
);
CREATE INDEX mobile_installations_recent ON mobile_installations(institution_id,last_verified_at DESC,id);

-- Serialize grants against revocation, including token rotation and profile changes.
CREATE FUNCTION register_school_installation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.installation_hash IS NULL THEN RETURN NEW; END IF;
  INSERT INTO mobile_installations(institution_id,installation_hash,platform,last_profile_id)
    SELECT p.institution_id,NEW.installation_hash,NEW.mobile_platform,p.id
    FROM auth_profiles p WHERE p.id=NEW.active_profile_id AND p.account_id=NEW.account_id AND p.is_active
    ON CONFLICT (institution_id,installation_hash) DO UPDATE
      SET last_verified_at=now(),last_profile_id=EXCLUDED.last_profile_id
      WHERE mobile_installations.revoked_at IS NULL AND mobile_installations.platform=EXCLUDED.platform;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_school_installation BEFORE INSERT OR UPDATE OF active_profile_id ON auth_sessions
  FOR EACH ROW EXECUTE FUNCTION register_school_installation();
