ALTER TABLE institutions ADD COLUMN import_activation text NOT NULL DEFAULT 'NONE'
  CHECK (import_activation IN ('NONE','MANUAL','SMS'));
ALTER TABLE people_import_jobs ADD COLUMN activation_method text NOT NULL DEFAULT 'NONE',
  ADD COLUMN invitation_count integer NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN import_mobile_cipher bytea,
  ADD COLUMN import_mobile_lookup bytea, ADD COLUMN import_mobile_mask text;
CREATE UNIQUE INDEX imported_student_phone ON students(institution_id,import_mobile_lookup)
  WHERE import_mobile_lookup IS NOT NULL AND NOT soft_deleted;

CREATE OR REPLACE VIEW school_invite_contacts AS
SELECT s.institution_id,s.campus_id,p.id AS source_id,p.full_name AS name,'PARENT'::text AS role_code,
 p.mobile_number AS mobile,p.imported_mobile,p.email,coalesce(p.mobile_lookup,contact_index(p.mobile_number)) AS lookup
FROM students s JOIN student_parents p ON p.student_id=s.id
WHERE s.is_active AND NOT s.soft_deleted
UNION ALL
SELECT s.institution_id,s.campus_id,s.id,s.full_name,'STUDENT',coalesce(s.student_mobile,s.import_mobile_mask),s.import_mobile_cipher,s.student_email,coalesce(s.import_mobile_lookup,contact_index(s.student_mobile))
FROM students s WHERE s.is_active AND NOT s.soft_deleted
UNION ALL
SELECT s.institution_id,s.primary_campus_id,s.id,s.full_name,
 CASE WHEN e.staff_category='TEACHING' THEN 'TEACHER' ELSE e.role_code END,
 c.mobile_primary,c.imported_mobile,c.email_official,coalesce(c.mobile_lookup,contact_index(c.mobile_primary))
FROM staff s JOIN staff_contacts c ON c.staff_id=s.id JOIN staff_employment e ON e.staff_id=s.id
WHERE s.is_active AND NOT s.soft_deleted AND e.employment_status='ACTIVE'
 AND (e.staff_category='TEACHING' OR e.role_code IN ('LIBRARIAN','FRONT_DESK','SECURITY','DRIVER','ATTENDANT'));
