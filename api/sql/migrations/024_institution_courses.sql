-- 024_institution_courses.sql
-- Creates institution-level courses catalog.

CREATE TABLE IF NOT EXISTS institution_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL,
  course_name TEXT NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, course_code),
  UNIQUE (institution_id, course_name)
);

CREATE INDEX IF NOT EXISTS idx_institution_courses_active
  ON institution_courses (institution_id, is_active, sort_order, course_name);

-- Seed institution-level courses from existing product-level courses if present.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_courses'
  ) THEN
    INSERT INTO institution_courses
      (institution_id, course_code, course_name, description, sort_order, is_active, created_by, updated_by, created_at, updated_at)
    SELECT
      i.id,
      pc.course_code,
      pc.course_name,
      pc.description,
      pc.sort_order,
      pc.is_active,
      pc.created_by,
      pc.updated_by,
      pc.created_at,
      pc.updated_at
    FROM institutions i
    CROSS JOIN product_courses pc
    ON CONFLICT (institution_id, course_code) DO UPDATE
      SET course_name = EXCLUDED.course_name,
          description = EXCLUDED.description,
          sort_order = EXCLUDED.sort_order,
          is_active = EXCLUDED.is_active,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW();
  END IF;
END $$;
