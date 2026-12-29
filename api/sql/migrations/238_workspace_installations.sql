-- A secondary school must be able to revoke a device even before online selection.
-- Do not change auth_sessions.active_profile_id or issue a new session here.
CREATE FUNCTION verify_workspace_installation(token_digest text,account uuid,school uuid,target uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE device auth_sessions%ROWTYPE;
BEGIN
  SELECT s.* INTO device FROM auth_sessions s
    JOIN auth_profiles p ON p.account_id=s.account_id AND p.id=target
    JOIN institutions i ON i.id=p.institution_id AND i.is_active
    WHERE s.account_id=account AND s.access_token_hash=token_digest
      AND s.revoked_at IS NULL AND s.expires_at>now()
      AND p.institution_id=school AND p.is_active;
  IF NOT FOUND THEN RETURN false; END IF;
  IF device.installation_hash IS NULL THEN RETURN NULL; END IF;
  INSERT INTO mobile_installations(institution_id,installation_hash,platform,last_profile_id)
    VALUES(school,device.installation_hash,device.mobile_platform,target)
    ON CONFLICT(institution_id,installation_hash) DO UPDATE
      SET last_verified_at=now(),last_profile_id=EXCLUDED.last_profile_id
    WHERE mobile_installations.revoked_at IS NULL AND mobile_installations.platform=EXCLUDED.platform;
  RETURN FOUND;
END $$;
