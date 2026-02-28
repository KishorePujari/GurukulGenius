-- 023_campus_enabled_courses.sql
-- Campus-level enabling of product-level courses.

CREATE TABLE IF NOT EXISTS campus_enabled_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES product_courses(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_campus_enabled_courses_lookup
  ON campus_enabled_courses (campus_id, is_enabled, course_id);
