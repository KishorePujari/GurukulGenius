-- 029_campus_course_sections.sql
-- Stores section definitions per campus and selected course.

CREATE TABLE IF NOT EXISTS campus_course_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES institution_courses(id) ON DELETE CASCADE,
  section_name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, course_id, section_name)
);

CREATE INDEX IF NOT EXISTS idx_campus_course_sections_lookup
  ON campus_course_sections (campus_id, course_id, is_active, sort_order);
