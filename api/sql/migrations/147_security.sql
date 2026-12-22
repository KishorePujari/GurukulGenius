INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('invitations.student','Invite students','USERS',true,now(),now())
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='STUDENT_INVITATIONS' AND p.permission_code='invitations.student'
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('COMPANY_CEO','COMPANY_ASSOCIATE','SUPER_ADMIN','CAMPUS_ADMIN')
AND p.permission_code='invitations.student'
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS live_account_sessions ON auth_sessions(account_id) WHERE revoked_at IS NULL;
CREATE OR REPLACE FUNCTION revoke_changed_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='auth_accounts' THEN
   UPDATE auth_sessions SET revoked_at=now()
   WHERE account_id=NEW.id AND revoked_at IS NULL AND
     (NOT NEW.is_active OR NEW.is_locked OR id::text IS DISTINCT FROM nullif(current_setting('gg.retain_session',true),''));
 ELSE
   UPDATE auth_sessions SET revoked_at=now()
   WHERE account_id=OLD.account_id AND active_profile_id=OLD.id AND revoked_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS account_session_guard ON auth_accounts;
CREATE TRIGGER account_session_guard AFTER UPDATE ON auth_accounts FOR EACH ROW
WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash OR NOT NEW.is_active OR NEW.is_locked
 OR (NEW.force_password_change AND NOT OLD.force_password_change))
EXECUTE FUNCTION revoke_changed_sessions();
DROP TRIGGER IF EXISTS profile_session_guard ON auth_profiles;
CREATE TRIGGER profile_session_guard AFTER UPDATE ON auth_profiles FOR EACH ROW
WHEN (NOT NEW.is_active OR OLD.account_id IS DISTINCT FROM NEW.account_id
 OR OLD.institution_id IS DISTINCT FROM NEW.institution_id OR OLD.campus_id IS DISTINCT FROM NEW.campus_id)
EXECUTE FUNCTION revoke_changed_sessions();
