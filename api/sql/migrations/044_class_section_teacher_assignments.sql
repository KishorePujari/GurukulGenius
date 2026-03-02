-- 044_class_section_teacher_assignments.sql
-- Adds validity metadata and role-level uniqueness for section teacher/coordinator assignments.

ALTER TABLE staff_teaching_assignments
  ADD COLUMN IF NOT EXISTS valid_from DATE,
  ADD COLUMN IF NOT EXISTS valid_to DATE,
  ADD COLUMN IF NOT EXISTS remarks TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_teaching_assignments_active_class_teacher
  ON staff_teaching_assignments (campus_course_section_id)
  WHERE is_active = TRUE
    AND is_class_teacher = TRUE
    AND campus_course_section_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_teaching_assignments_active_class_coordinator
  ON staff_teaching_assignments (campus_course_section_id)
  WHERE is_active = TRUE
    AND is_coordinator = TRUE
    AND campus_course_section_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_staff_teaching_assignments_section_role
  ON staff_teaching_assignments (campus_course_section_id, is_active, is_class_teacher, is_coordinator, updated_at DESC);
