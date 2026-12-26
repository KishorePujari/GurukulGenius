-- Older HR imports can have a teaching row without a corresponding role row.
-- Prefer the role row for a mirrored slot, without rewriting historical records.
CREATE VIEW section_assignment_review AS
SELECT a.institution_id,a.campus_course_section_id AS section_id,a.id AS assignment_id,
       a.software_role_id,r.role_code,a.institution_subject_id,a.staff_id,a.valid_from,a.valid_to,a.remarks
FROM class_section_staff_assignments a
JOIN software_class_assignment_roles r ON r.id=a.software_role_id
JOIN staff st ON st.id=a.staff_id AND st.institution_id=a.institution_id
WHERE a.is_active
UNION ALL
SELECT st.institution_id,a.campus_course_section_id,a.id,r.id,r.role_code,
       CASE WHEN r.role_code='SUBJECT_TEACHER' THEN a.institution_subject_id END,
       a.staff_id,a.valid_from,a.valid_to,a.remarks
FROM staff_teaching_assignments a JOIN staff st ON st.id=a.staff_id
JOIN campus_course_sections cs ON cs.id=a.campus_course_section_id
JOIN campus_course_offerings o ON o.id=cs.campus_course_offering_id AND o.institution_id=st.institution_id AND o.campus_id=cs.campus_id
JOIN software_class_assignment_roles r ON
  (a.is_class_teacher AND r.role_code='PRIMARY_CLASS_TEACHER') OR
  (a.is_coordinator AND r.role_code='CLASS_COORDINATOR') OR
  (a.institution_subject_id IS NOT NULL AND r.role_code='SUBJECT_TEACHER')
WHERE a.is_active AND NOT EXISTS (
  SELECT FROM class_section_staff_assignments m
  WHERE m.institution_id=st.institution_id AND m.campus_course_section_id=a.campus_course_section_id
    AND m.is_active AND m.software_role_id=r.id
    AND (r.role_code<>'SUBJECT_TEACHER' OR m.institution_subject_id=a.institution_subject_id)
);
