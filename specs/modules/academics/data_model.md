# Academics Module Data Model

## course_subject_mappings

Fields:
- id
- institution_id
- campus_id nullable
- program_id
- subject_id
- academic_year_id nullable
- sort_order nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Maps subjects to academic programs/courses.

---

## class_sections

Fields:
- id
- institution_id
- campus_id
- academic_year_id
- program_id
- class_name
- section_name nullable
- batch_name nullable
- room_id nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Academic grouping for delivery.

---

## section_assignment_roles_software

Fields:
- id
- code
- name
- description nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Global assignment role catalog.

---

## section_assignment_roles_institution

Fields:
- id
- institution_id
- code
- name
- description nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Institution-specific role catalog or override.

---

## section_assignments

Fields:
- id
- institution_id
- campus_id
- class_section_id
- assignment_role_code
- staff_user_id
- effective_from nullable
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Assigns staff to sections with academic role.

---

## course_attendance_policy_mappings

Fields:
- id
- institution_id
- campus_id nullable
- program_id
- attendance_policy_id
- effective_from nullable
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Maps attendance policy to program/course.

---

## section_attendance_policy_mappings

Fields:
- id
- institution_id
- campus_id
- class_section_id
- attendance_policy_id
- effective_from nullable
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Overrides or specifies attendance policy at section level.