-- Resolve each family contact once, rather than testing every account against every child.
CREATE OR REPLACE VIEW family_communication_links AS
 WITH contacts AS (
   SELECT p.student_id,'PARENT'::text AS role_code,coalesce(p.mobile_lookup,contact_index(p.mobile_number)) AS lookup
   FROM student_parents p
   UNION ALL
   SELECT s.id,'STUDENT',coalesce(s.import_mobile_lookup,contact_index(s.student_mobile))
   FROM students s WHERE s.is_active AND NOT s.soft_deleted
 )
 SELECT DISTINCT st.institution_id,st.campus_id,st.id student_id,pr.id profile_id,pr.account_id,
 st.full_name,d.campus_course_section_id section_id,r.role_code
 FROM students st JOIN contacts ct ON ct.student_id=st.id
 JOIN auth_accounts ac ON ac.is_active AND NOT ac.is_locked AND contact_index(ac.mobile)=ct.lookup
 JOIN auth_profiles pr ON pr.account_id=ac.id AND pr.institution_id=st.institution_id AND pr.is_active
 AND (pr.campus_id IS NULL OR pr.campus_id=st.campus_id)
 JOIN auth_profile_roles ar ON ar.profile_id=pr.id AND ar.is_active
 JOIN roles r ON r.id=ar.role_id AND r.is_active AND r.role_code=ct.role_code
 LEFT JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=st.institution_id
 AND d.campus_id=st.campus_id AND d.is_active AND d.is_current
 WHERE st.is_active AND NOT st.soft_deleted;

INSERT INTO family_communication_receipts(institution_id,campus_id,module,record_id,student_id,profile_id,read_at,acknowledged_at)
 SELECT DISTINCT c.institution_id,s.campus_id,'circular',c.id,t.student_id,t.profile_id,coalesce(l.read_at,a.acked_at),a.acked_at
 FROM circulars c JOIN LATERAL circular_targets(c.institution_id,c.id) t ON t.role_code='PARENT'
 JOIN students s ON s.id=t.student_id AND s.institution_id=c.institution_id
 LEFT JOIN circular_read_log l ON l.circular_id=c.id AND l.profile_id=t.profile_id
 LEFT JOIN circular_acknowledgements a ON a.circular_id=c.id AND a.profile_id=t.profile_id
 WHERE c.status='PUBLISHED' AND c.circular_code NOT LIKE 'NTC-%' AND coalesce(l.read_at,a.acked_at) IS NOT NULL
 ON CONFLICT DO NOTHING;
CREATE INDEX circular_dispatch_ready ON circular_dispatch(available_at);
CREATE INDEX circular_ballot_totals ON circular_ballots(institution_id,circular_id);
