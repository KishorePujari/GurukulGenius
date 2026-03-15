-- 057_section_attendance_policy_mappings.sql
-- Section-level attendance policy mapping with effective dates.

CREATE TABLE IF NOT EXISTS section_attendance_policy_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_course_section_id UUID NOT NULL REFERENCES campus_course_sections(id) ON DELETE CASCADE,
  policy_id UUID NOT NULL REFERENCES attendance_policies(id) ON DELETE RESTRICT,
  effective_from DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_course_section_id, effective_from)
);

CREATE INDEX IF NOT EXISTS idx_section_attendance_policy_scope
  ON section_attendance_policy_mappings (institution_id, campus_course_section_id, effective_from DESC)
  WHERE is_active = TRUE;
