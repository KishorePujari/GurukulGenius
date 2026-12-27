ALTER TABLE circulars
  ADD COLUMN circular_revision integer NOT NULL DEFAULT 1,
  ADD COLUMN send_at timestamptz,
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN awaiting_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN approved_by uuid,
  ADD COLUMN published_on timestamptz,
  ADD COLUMN reminder_at timestamptz,
  ADD COLUMN section_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN learner_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN private_poll boolean NOT NULL DEFAULT false,
  ADD COLUMN allow_changes boolean NOT NULL DEFAULT false,
  ADD COLUMN both_guardians boolean NOT NULL DEFAULT false;
CREATE INDEX circular_scheduled ON circulars(send_at) WHERE send_at IS NOT NULL AND status='DRAFT';
CREATE INDEX circular_reminders ON circulars(reminder_at) WHERE reminder_at IS NOT NULL AND status='PUBLISHED';
CREATE TABLE circular_policy(
 institution_id uuid PRIMARY KEY REFERENCES institutions, teacher_approval boolean NOT NULL DEFAULT true,
 reminders boolean NOT NULL DEFAULT false, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE circular_groups(
 institution_id uuid REFERENCES institutions, campus_id uuid REFERENCES campuses, profile_id uuid REFERENCES auth_profiles,
 name text, sections uuid[] NOT NULL, learners uuid[] NOT NULL, roles text[] NOT NULL, profiles uuid[] NOT NULL,
 PRIMARY KEY(institution_id,campus_id,profile_id,name)
);
CREATE TABLE family_communication_receipts(
 institution_id uuid REFERENCES institutions, campus_id uuid REFERENCES campuses, module text, record_id uuid,
 student_id uuid REFERENCES students, profile_id uuid REFERENCES auth_profiles,
 read_at timestamptz NOT NULL DEFAULT now(), acknowledged_at timestamptz,
 PRIMARY KEY(institution_id,module,record_id,student_id,profile_id)
);
CREATE INDEX circular_student_reply ON circular_responses(circular_id,student_id);
CREATE VIEW family_communication_links AS
 SELECT DISTINCT st.institution_id,st.campus_id,st.id student_id,pr.id profile_id,pr.account_id,
 st.full_name, d.campus_course_section_id section_id,r.role_code
 FROM students st JOIN auth_profiles pr ON pr.institution_id=st.institution_id AND pr.is_active
 AND (pr.campus_id IS NULL OR pr.campus_id=st.campus_id)
 JOIN auth_accounts ac ON ac.id=pr.account_id AND ac.is_active AND NOT ac.is_locked
 JOIN auth_profile_roles ar ON ar.profile_id=pr.id AND ar.is_active
 JOIN roles r ON r.id=ar.role_id AND r.is_active AND r.role_code IN ('PARENT','STUDENT')
 LEFT JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=st.institution_id AND d.campus_id=st.campus_id AND d.is_active AND d.is_current
 WHERE st.is_active AND NOT st.soft_deleted AND (
 (r.role_code='PARENT' AND EXISTS(SELECT FROM student_parents p WHERE p.student_id=st.id AND
 (p.mobile_number=ac.mobile OR p.mobile_lookup=contact_index(ac.mobile))))
 OR (r.role_code='STUDENT' AND (st.student_mobile=ac.mobile OR st.import_mobile_lookup=contact_index(ac.mobile))));
CREATE FUNCTION circular_targets(school uuid, item uuid)
RETURNS TABLE(profile_id uuid,account_id uuid,role_code text,student_id uuid,unit_id uuid,label text,section_id uuid)
LANGUAGE sql STABLE AS $$
 SELECT DISTINCT p.id,p.account_id,r.role_code::text,f.student_id,
 CASE WHEN r.role_code='PARENT' THEN f.student_id ELSE p.id END,
 coalesce(f.full_name,p.display_name)::text,f.section_id
 FROM circulars c JOIN circular_audience a ON a.circular_id=c.id AND a.is_active
 JOIN auth_profiles p ON p.institution_id=c.institution_id AND p.is_active
 JOIN auth_accounts ac ON ac.id=p.account_id AND ac.is_active AND NOT ac.is_locked
 JOIN auth_profile_roles ar ON ar.profile_id=p.id AND ar.is_active
 JOIN roles r ON r.id=ar.role_id AND r.is_active
 LEFT JOIN family_communication_links f ON f.institution_id=c.institution_id AND f.profile_id=p.id
   AND f.role_code=r.role_code AND (c.campus_id IS NULL OR f.campus_id=c.campus_id)
 WHERE c.id=item AND c.institution_id=school AND c.is_active AND NOT c.soft_deleted AND c.circular_code NOT LIKE 'NTC-%'
 AND (c.campus_id IS NULL OR p.campus_id=c.campus_id OR f.campus_id=c.campus_id)
 AND (a.campus_id IS NULL OR a.campus_id=c.campus_id)
 AND (r.role_code NOT IN ('PARENT','STUDENT') OR f.student_id IS NOT NULL)
 AND (NOT c.both_guardians AND c.response_mode<>'CONSENT' OR r.role_code='PARENT')
 AND (cardinality(c.section_ids)=0 OR f.section_id=ANY(c.section_ids))
 AND (cardinality(c.learner_ids)=0 OR f.student_id=ANY(c.learner_ids))
 AND (a.audience_type='ALL' OR a.audience_type='ROLE' AND a.role_code=r.role_code
 OR a.audience_type='PROFILE' AND a.profile_id=p.id OR a.audience_type='WARD' AND a.profile_id=f.student_id)
$$;
CREATE FUNCTION circular_progress(school uuid,item uuid)
RETURNS TABLE(unit_id uuid,label text,section_name text,profiles uuid[],read_at timestamptz,acked_at timestamptz,
 responded_at timestamptz,done boolean,guardian_log jsonb)
LANGUAGE sql STABLE AS $$
 WITH units AS (
 SELECT t.unit_id,min(t.label) AS label,min(s.section_name) AS section_name,array_agg(DISTINCT t.profile_id) AS profiles,
 min(CASE WHEN t.role_code='PARENT' THEN f.read_at ELSE l.read_at END) AS read_at,
 min(CASE WHEN t.role_code='PARENT' THEN f.acknowledged_at ELSE a.acked_at END) AS acked_at,
 CASE WHEN NOT c.both_guardians OR count(DISTINCT t.account_id) FILTER(WHERE v.id IS NOT NULL)>=2
 THEN max(v.submitted_at) END AS responded_at,
 c.requires_response,c.requires_acknowledgement,
 jsonb_agg(DISTINCT jsonb_build_object('name',p.display_name,'read',f.read_at,'ack',f.acknowledged_at))
 FILTER(WHERE t.role_code='PARENT') AS guardian_log
 FROM circular_targets(school,item) t JOIN circulars c ON c.id=item AND c.institution_id=school
 JOIN auth_profiles p ON p.id=t.profile_id AND p.institution_id=school
 LEFT JOIN campus_course_sections s ON s.id=t.section_id
 LEFT JOIN family_communication_receipts f ON f.institution_id=school AND f.module='circular' AND f.record_id=item
 AND f.student_id=t.student_id AND f.profile_id=t.profile_id
 LEFT JOIN circular_read_log l ON l.circular_id=item AND l.profile_id=t.profile_id
 LEFT JOIN circular_acknowledgements a ON a.circular_id=item AND a.profile_id=t.profile_id
 LEFT JOIN circular_responses v ON v.circular_id=item AND v.profile_id=t.profile_id AND v.student_id IS NOT DISTINCT FROM t.student_id
 GROUP BY t.unit_id,c.requires_response,c.requires_acknowledgement,c.both_guardians)
 SELECT unit_id,label,section_name::text,profiles,read_at,acked_at,responded_at,
 CASE WHEN requires_response THEN responded_at IS NOT NULL WHEN requires_acknowledgement THEN acked_at IS NOT NULL
 ELSE read_at IS NOT NULL END,guardian_log FROM units
$$;
CREATE TABLE circular_dispatch(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid REFERENCES campuses,circular_id uuid PRIMARY KEY REFERENCES circulars ON DELETE CASCADE,
 actor uuid NOT NULL, available_at timestamptz NOT NULL DEFAULT now(),attempts integer NOT NULL DEFAULT 0
);
CREATE TABLE circular_ballots(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid REFERENCES campuses,
 circular_id uuid NOT NULL REFERENCES circulars ON DELETE CASCADE, choices uuid[] NOT NULL
);
