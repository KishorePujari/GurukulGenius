-- Reuse the communication outbox. Keep a delivery watermark after the worker removes the job.
ALTER TABLE circulars ADD COLUMN notice_dispatched uuid;
CREATE FUNCTION notice_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.circular_code LIKE 'NTC-%' THEN
   IF TG_OP='UPDATE' AND NEW.section_ids IS DISTINCT FROM OLD.section_ids THEN
     NEW.notice_revision:=gen_random_uuid();
   END IF;
   IF NEW.status='PUBLISHED' THEN
     NEW.send_at:=NULL;
     IF TG_OP='INSERT' OR OLD.status<>'PUBLISHED' THEN NEW.published_on:=now(); END IF;
   ELSIF NEW.status='ARCHIVED' THEN NEW.send_at:=NULL;
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notice_publication BEFORE INSERT OR UPDATE ON circulars
 FOR EACH ROW EXECUTE FUNCTION notice_publication();

CREATE FUNCTION queue_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.circular_code LIKE 'NTC-%' AND NEW.status='PUBLISHED' AND NEW.is_active AND NOT NEW.soft_deleted
   AND NEW.notice_dispatched IS DISTINCT FROM NEW.notice_revision AND coalesce(NEW.updated_by,NEW.created_by) IS NOT NULL THEN
   INSERT INTO circular_dispatch(institution_id,campus_id,circular_id,actor)
    VALUES(NEW.institution_id,NEW.campus_id,NEW.id,coalesce(NEW.updated_by,NEW.created_by))
   ON CONFLICT(circular_id) DO UPDATE SET campus_id=excluded.campus_id,actor=excluded.actor,attempts=0,available_at=now();
 END IF;
 RETURN NULL;
END $$;
UPDATE circulars SET notice_dispatched=notice_revision WHERE circular_code LIKE 'NTC-%' AND status='PUBLISHED';
CREATE TRIGGER queue_notice AFTER INSERT OR UPDATE ON circulars FOR EACH ROW EXECUTE FUNCTION queue_notice();

CREATE FUNCTION notice_targets(school uuid,item uuid)
RETURNS TABLE(profile_id uuid,account_id uuid,unit_id uuid,student_id uuid,label text,role_code text)
LANGUAGE sql STABLE AS $$
 SELECT DISTINCT p.id,p.account_id,
 CASE WHEN r.role_code='PARENT' THEN coalesce(f.student_id,p.id) ELSE p.id END,
 CASE WHEN r.role_code='PARENT' THEN f.student_id END,
 coalesce(f.full_name,p.display_name)::text,r.role_code::text
 FROM circulars c JOIN circular_audience a ON a.circular_id=c.id AND a.is_active
 JOIN auth_profiles p ON p.institution_id=c.institution_id AND p.is_active
 JOIN auth_accounts ac ON ac.id=p.account_id AND ac.is_active AND NOT ac.is_locked
 JOIN auth_profile_roles ar ON ar.profile_id=p.id AND ar.is_active
 JOIN roles r ON r.id=ar.role_id AND r.is_active
 LEFT JOIN family_communication_links f ON f.institution_id=c.institution_id AND f.profile_id=p.id
 AND f.role_code=r.role_code AND (c.campus_id IS NULL OR f.campus_id=c.campus_id)
 WHERE c.id=item AND c.institution_id=school AND c.is_active AND NOT c.soft_deleted AND c.circular_code LIKE 'NTC-%'
 AND (c.campus_id IS NULL OR p.campus_id=c.campus_id OR f.campus_id=c.campus_id)
 AND (a.campus_id IS NULL OR a.campus_id=c.campus_id)
 AND (cardinality(c.section_ids)=0 OR f.section_id=ANY(c.section_ids))
 AND (a.audience_type='ALL' OR a.audience_type='ROLE' AND a.role_code=r.role_code
 OR a.audience_type='PROFILE' AND a.profile_id=p.id)
$$;

CREATE FUNCTION notice_progress(school uuid,item uuid)
RETURNS TABLE(unit_id uuid,label text,role_code text,read_at timestamptz,acknowledged_at timestamptz)
LANGUAGE sql STABLE AS $$
 SELECT t.unit_id,min(t.label),min(t.role_code),
 min(CASE WHEN t.student_id IS NULL THEN n.read_at ELSE f.read_at END),
 min(CASE WHEN t.student_id IS NULL THEN n.acknowledged_at ELSE f.acknowledged_at END)
 FROM notice_targets(school,item) t JOIN circulars c ON c.institution_id=school AND c.id=item
 LEFT JOIN notice_receipts n ON n.institution_id=school AND n.notice_id=item AND n.revision=c.notice_revision AND n.profile_id=t.profile_id
 LEFT JOIN family_communication_receipts f ON f.institution_id=school AND f.module='notice' AND f.record_id=c.notice_revision
 AND f.student_id=t.student_id AND f.profile_id=t.profile_id
 GROUP BY t.unit_id
$$;

-- Only attribute historical receipts when there is exactly one possible child.
INSERT INTO family_communication_receipts(institution_id,campus_id,module,record_id,student_id,profile_id,read_at,acknowledged_at)
 SELECT n.institution_id,(array_agg(l.campus_id))[1],'notice',n.revision,(array_agg(l.student_id))[1],n.profile_id,n.read_at,n.acknowledged_at
 FROM notice_receipts n JOIN family_communication_links l ON l.institution_id=n.institution_id AND l.profile_id=n.profile_id
 AND l.role_code='PARENT' AND (n.campus_id IS NULL OR l.campus_id=n.campus_id)
 GROUP BY n.institution_id,n.notice_id,n.revision,n.profile_id HAVING count(DISTINCT l.student_id)=1
 ON CONFLICT DO NOTHING;

INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,audience_roles,audience_permissions,audience_features)
 VALUES('NOTICE_PUBLISHED','New notices','School announcements','DIGITAL_NOTICE_BOARD','{*}','{noticeboard.view,noticeboard.manage}','{DIGITAL_NOTICE_BOARD}')
 ON CONFLICT(notification_code) DO NOTHING;
