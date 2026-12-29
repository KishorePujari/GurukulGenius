-- Each selectable context retains a real profile ID for session, routing and vault checks.
ALTER TABLE auth_profiles ADD COLUMN context_parent_id uuid REFERENCES auth_profiles(id) ON DELETE CASCADE,
  ADD COLUMN last_selected_at timestamptz;
CREATE INDEX profile_context_parent ON auth_profiles(context_parent_id) WHERE context_parent_id IS NOT NULL;

-- Called after an administrator replaces the root's role and campus assignments.
-- Reuse matching IDs, never recycle a removed context for a different role or site.
CREATE FUNCTION split_profile_contexts(source_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  src auth_profiles%ROWTYPE;
  main_role uuid;
  sites uuid[];
  target uuid;
  pair record;
  retained uuid[] := '{}';
BEGIN
  SELECT * INTO STRICT src FROM auth_profiles WHERE id=source_id AND context_parent_id IS NULL FOR UPDATE;
  SELECT role_id INTO STRICT main_role FROM auth_profile_roles WHERE profile_id=src.id AND is_active
    ORDER BY is_primary DESC,created_at,id LIMIT 1;
  SELECT array_agg(m.campus_id) INTO sites FROM auth_profile_campuses m
    JOIN campuses c ON c.id=m.campus_id AND c.institution_id=src.institution_id
    WHERE m.profile_id=src.id AND m.is_active;
  IF sites IS NULL THEN
    IF EXISTS(SELECT FROM auth_profile_campuses WHERE profile_id=src.id AND is_active) THEN
      RAISE EXCEPTION 'No authorized campus for context';
    END IF;
    sites:=ARRAY[src.campus_id];
  ELSIF src.campus_id IS NULL OR NOT src.campus_id=ANY(sites) THEN
    UPDATE auth_profiles SET campus_id=sites[1] WHERE id=src.id RETURNING * INTO src;
  END IF;
  FOR pair IN SELECT r.id,r.role_code,s.site FROM auth_profile_roles ar JOIN roles r ON r.id=ar.role_id
      CROSS JOIN unnest(sites) s(site) WHERE ar.profile_id=src.id AND ar.is_active
  LOOP
    IF pair.id=main_role AND pair.site IS NOT DISTINCT FROM src.campus_id THEN CONTINUE; END IF;
    SELECT p.id INTO target FROM auth_profiles p JOIN auth_profile_roles ar ON ar.profile_id=p.id
      WHERE p.context_parent_id=src.id AND p.account_id=src.account_id AND p.institution_id=src.institution_id
        AND p.campus_id IS NOT DISTINCT FROM pair.site AND ar.role_id=pair.id AND ar.is_primary
        AND p.retired_by_transfer IS NULL ORDER BY p.is_active DESC,p.id LIMIT 1;
    IF target IS NULL THEN
      INSERT INTO auth_profiles(account_id,institution_id,campus_id,display_name,profile_type,context_parent_id,is_active)
        VALUES(src.account_id,src.institution_id,pair.site,src.display_name,
          CASE WHEN pair.role_code IN ('PARENT','STUDENT') THEN pair.role_code
               WHEN pair.role_code='TEACHER' THEN 'STAFF' ELSE 'SYSTEM' END,src.id,src.is_active)
        RETURNING id INTO target;
      INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) VALUES(target,pair.id,true);
      IF pair.site IS NOT NULL THEN
        INSERT INTO auth_profile_campuses(profile_id,campus_id) VALUES(target,pair.site);
      END IF;
    ELSE
      UPDATE auth_profiles SET is_active=src.is_active,display_name=src.display_name WHERE id=target;
    END IF;
    retained:=array_append(retained,target);
  END LOOP;
  UPDATE auth_profiles SET is_active=false,last_selected_at=NULL WHERE context_parent_id=src.id
    AND institution_id=src.institution_id AND account_id=src.account_id AND NOT id=ANY(retained) AND is_active;
  UPDATE auth_profile_roles SET is_active=(role_id=main_role),is_primary=(role_id=main_role)
    WHERE profile_id=src.id AND is_active;
  UPDATE auth_profile_campuses SET is_active=false WHERE profile_id=src.id AND is_active
    AND campus_id IS DISTINCT FROM src.campus_id;
END $$;

SELECT split_profile_contexts(p.id) FROM auth_profiles p
WHERE p.context_parent_id IS NULL AND p.is_active AND (
  (SELECT count(*) FROM auth_profile_roles WHERE profile_id=p.id AND is_active)>1 OR
  (SELECT count(*) FROM auth_profile_campuses WHERE profile_id=p.id AND is_active)>1);

CREATE FUNCTION retire_profile_contexts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE auth_profiles SET is_active=false,last_selected_at=NULL
    WHERE context_parent_id=OLD.id AND account_id=OLD.account_id AND institution_id=OLD.institution_id AND is_active;
  RETURN NEW;
END $$;
CREATE TRIGGER retire_profile_contexts AFTER UPDATE OF is_active,account_id,institution_id ON auth_profiles
  FOR EACH ROW WHEN (OLD.context_parent_id IS NULL AND (NOT NEW.is_active OR NEW.account_id<>OLD.account_id
    OR NEW.institution_id<>OLD.institution_id)) EXECUTE FUNCTION retire_profile_contexts();

-- Administrative grouping only. Runtime permissions always use the individual ID.
CREATE VIEW managed_profile_contexts AS
  SELECT COALESCE(p.context_parent_id,p.id) AS root_id,p.id,p.account_id,p.institution_id,p.campus_id
  FROM auth_profiles p WHERE p.is_active;
