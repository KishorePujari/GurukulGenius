-- Family contact matching follows familyWards. Never infer access from an account
-- alone: a live role at the sending campus is required.
CREATE INDEX IF NOT EXISTS transfer_family_profiles
 ON auth_profiles(institution_id,campus_id,account_id);
CREATE INDEX IF NOT EXISTS transfer_family_student
 ON students(institution_id,campus_id,student_mobile) WHERE is_active AND NOT soft_deleted;
CREATE INDEX IF NOT EXISTS transfer_parent_mobile ON student_parents(mobile_number,student_id);

-- Only a profile retired by this workflow can be restored on a return move.
-- An administrative edit, including explicitly disabling it, cancels that eligibility.
ALTER TABLE auth_profiles ADD COLUMN retired_by_transfer uuid REFERENCES student_campus_transfers ON DELETE SET NULL;
CREATE FUNCTION clear_transfer_retirement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.retired_by_transfer:=NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER clear_transfer_retirement BEFORE UPDATE ON auth_profiles
 FOR EACH ROW WHEN (OLD.retired_by_transfer IS NOT NULL) EXECUTE FUNCTION clear_transfer_retirement();

CREATE FUNCTION sync_transfer_family(school uuid, transfer uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
 t student_campus_transfers%ROWTYPE;
 f record;
 target uuid;
 keep_source boolean;
 outcome text;
BEGIN
 SELECT r.* INTO t FROM student_campus_transfers r
 JOIN students st ON st.id=r.student_id AND st.institution_id=r.institution_id
   AND st.campus_id=r.destination AND st.is_active AND NOT st.soft_deleted
 JOIN campuses cp ON cp.id=r.destination AND cp.institution_id=r.institution_id AND cp.is_active
 WHERE r.institution_id=school AND r.id=transfer AND r.state='Approved'
 FOR UPDATE OF r,st;
 IF NOT FOUND THEN RETURN; END IF;

 FOR f IN
   SELECT p.id,p.display_name,a.id AS account,a.mobile,g.role_id,r.role_code
   FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
   JOIN auth_profile_roles g ON g.profile_id=p.id AND g.is_active AND g.is_primary
   JOIN roles r ON r.id=g.role_id AND r.is_active AND r.role_code IN ('PARENT','STUDENT')
   JOIN students st ON st.id=t.student_id AND st.institution_id=school AND st.campus_id=t.destination
   WHERE p.institution_id=school AND p.campus_id=t.campus_id AND p.is_active
     AND p.profile_type IN (r.role_code,'SYSTEM') AND a.mobile ~ '^[0-9]{10,15}$'
     AND (NOT EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id)
       OR EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=t.campus_id AND m.is_active))
     AND NOT EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=t.destination AND NOT m.is_active)
     AND ((r.role_code='STUDENT' AND (st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile)))
       OR (r.role_code='PARENT' AND EXISTS(SELECT FROM student_parents sp WHERE sp.student_id=st.id
         AND (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile)))))
   ORDER BY a.id,p.id FOR UPDATE OF a,p,g
 LOOP
   -- Do not regrant previously disabled roles, profiles or destination mappings.
   SELECT p.id INTO target FROM auth_profiles p JOIN auth_profile_roles g ON g.profile_id=p.id
     WHERE p.account_id=f.account AND p.institution_id=school AND p.campus_id=t.destination
       AND g.role_id=f.role_id AND g.is_active AND g.is_primary
       AND (p.is_active OR (p.retired_by_transfer IS NOT NULL
         AND NOT EXISTS(SELECT FROM auth_profile_roles x WHERE x.profile_id=p.id AND x.is_active AND x.role_id<>g.role_id)
         AND NOT EXISTS(SELECT FROM auth_profile_campuses x WHERE x.profile_id=p.id AND x.is_active AND x.campus_id<>t.destination)))
       AND (NOT EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id)
         OR EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=t.destination AND m.is_active))
     ORDER BY p.is_active DESC,p.id LIMIT 1 FOR UPDATE OF p,g;
   IF target IS NULL AND EXISTS(
     SELECT FROM auth_profiles p JOIN auth_profile_roles g ON g.profile_id=p.id
     WHERE p.account_id=f.account AND p.institution_id=school AND g.role_id=f.role_id
       AND (p.campus_id=t.destination OR p.campus_id IS NULL)
   ) THEN CONTINUE; END IF;

   SELECT EXISTS(SELECT FROM students st WHERE st.institution_id=school AND st.campus_id=t.campus_id
     AND st.is_active AND NOT st.soft_deleted AND (
       (f.role_code='PARENT' AND EXISTS(SELECT FROM student_parents sp WHERE sp.student_id=st.id
         AND (sp.mobile_number=f.mobile OR sp.mobile_lookup=contact_index(f.mobile))))
       OR (f.role_code='STUDENT' AND (st.student_mobile=f.mobile OR st.import_mobile_lookup=contact_index(f.mobile)))))
     OR EXISTS(SELECT FROM auth_profile_roles g WHERE g.profile_id=f.id AND g.role_id<>f.role_id AND g.is_active)
     OR EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=f.id AND m.campus_id<>t.campus_id AND m.is_active)
     INTO keep_source;

   IF target IS NOT NULL THEN
     outcome:='REUSED';
     UPDATE auth_profiles SET is_active=true,updated_at=now()
       WHERE id=target AND institution_id=school AND campus_id=t.destination AND retired_by_transfer IS NOT NULL;
     IF NOT keep_source THEN
       UPDATE auth_profiles SET is_active=false,is_default=false,retired_by_transfer=t.id,updated_at=now()
         WHERE institution_id=school AND id=f.id AND campus_id=t.campus_id;
     END IF;
   ELSIF keep_source THEN
     INSERT INTO auth_profiles(account_id,institution_id,campus_id,display_name,profile_type,is_default)
       VALUES(f.account,school,t.destination,f.display_name,f.role_code,false) RETURNING id INTO target;
     INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active) VALUES(target,f.role_id,true,true);
     INSERT INTO auth_profile_campuses(profile_id,campus_id) VALUES(target,t.destination);
     outcome:='ADDED';
   ELSE
     -- The profile_session_guard trigger invalidates only sessions using this profile.
     UPDATE auth_profiles SET campus_id=t.destination,updated_at=now()
       WHERE id=f.id AND institution_id=school AND campus_id=t.campus_id;
     DELETE FROM auth_profile_campuses WHERE profile_id=f.id AND campus_id=t.campus_id;
     INSERT INTO auth_profile_campuses(profile_id,campus_id) VALUES(f.id,t.destination);
     target:=f.id;
     outcome:='MOVED';
   END IF;
   UPDATE user_invitations SET token_hash=NULL,delivery=NULL,revoked_at=now(),updated_at=now()
     WHERE institution_id=school AND role_code=f.role_code AND mobile_lookup=contact_index(f.mobile)
       AND (campus_id=t.destination OR (campus_id=t.campus_id AND NOT keep_source))
       AND activated_at IS NULL AND revoked_at IS NULL;
   INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json)
     SELECT school,p.account_id,p.id,'TRANSFER_FAMILY_'||outcome,'SUCCESS','STUDENTS',
       jsonb_build_object('transfer',transfer,'profile',target,'role',f.role_code,'campusId',t.destination)
     FROM auth_profiles p WHERE p.id=t.decided_by AND p.institution_id=school;
 END LOOP;
END $$;

-- Only repair the latest still-current approval. Do not replay old campus moves.
SELECT sync_transfer_family(institution_id,id) FROM (
 SELECT DISTINCT ON (institution_id,student_id) institution_id,student_id,id
 FROM student_campus_transfers WHERE state='Approved'
 ORDER BY institution_id,student_id,decided_at DESC,id
) latest;
