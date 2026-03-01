-- 030_academic_year_course_offerings.sql
-- Introduces institution academic years and year-scoped campus course offerings.

CREATE TABLE IF NOT EXISTS institution_academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  year_code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, year_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_institution_academic_years_current
  ON institution_academic_years (institution_id)
  WHERE is_current = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_institution_academic_years_lookup
  ON institution_academic_years (institution_id, is_active, start_date DESC NULLS LAST, year_code DESC);

CREATE TABLE IF NOT EXISTS campus_course_offerings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES institution_courses(id) ON DELETE CASCADE,
  academic_year_id UUID NOT NULL REFERENCES institution_academic_years(id) ON DELETE RESTRICT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  seats_planned INT,
  seats_filled INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, course_id, academic_year_id)
);

CREATE INDEX IF NOT EXISTS idx_campus_course_offerings_lookup
  ON campus_course_offerings (institution_id, campus_id, academic_year_id, is_active, is_enabled);

-- Seed one current academic year per institution if missing.
WITH base_year AS (
  SELECT
    i.id AS institution_id,
    CASE
      WHEN EXTRACT(MONTH FROM NOW())::INT >= 6 THEN EXTRACT(YEAR FROM NOW())::INT
      ELSE EXTRACT(YEAR FROM NOW())::INT - 1
    END AS start_year
  FROM institutions i
),
normalized AS (
  SELECT
    institution_id,
    start_year,
    start_year + 1 AS end_year
  FROM base_year
)
INSERT INTO institution_academic_years
  (institution_id, year_code, display_name, start_date, end_date, is_current, is_active, created_at, updated_at)
SELECT
  n.institution_id,
  (n.start_year::TEXT || '-' || n.end_year::TEXT) AS year_code,
  (n.start_year::TEXT || '-' || n.end_year::TEXT) AS display_name,
  make_date(n.start_year, 6, 1) AS start_date,
  make_date(n.end_year, 5, 31) AS end_date,
  TRUE,
  TRUE,
  NOW(),
  NOW()
FROM normalized n
ON CONFLICT (institution_id, year_code) DO NOTHING;

-- Ensure exactly one current year exists per institution.
WITH ranked AS (
  SELECT
    id,
    institution_id,
    ROW_NUMBER() OVER (
      PARTITION BY institution_id
      ORDER BY is_current DESC, COALESCE(start_date, DATE '1900-01-01') DESC, year_code DESC
    ) AS rn
  FROM institution_academic_years
  WHERE is_active = TRUE
)
UPDATE institution_academic_years ay
SET is_current = (r.rn = 1),
    updated_at = NOW()
FROM ranked r
WHERE r.id = ay.id
  AND ay.is_current IS DISTINCT FROM (r.rn = 1);

-- Migrate legacy campus_enabled_courses -> campus_course_offerings (current year).
INSERT INTO campus_course_offerings
  (institution_id, campus_id, course_id, academic_year_id, is_enabled, is_active, created_by, updated_by, created_at, updated_at)
SELECT
  c.institution_id,
  cec.campus_id,
  cec.course_id,
  ay.id AS academic_year_id,
  cec.is_enabled,
  TRUE,
  cec.created_by,
  cec.updated_by,
  cec.created_at,
  cec.updated_at
FROM campus_enabled_courses cec
JOIN campuses c
  ON c.id = cec.campus_id
JOIN institution_academic_years ay
  ON ay.institution_id = c.institution_id
 AND ay.is_current = TRUE
 AND ay.is_active = TRUE
ON CONFLICT (campus_id, course_id, academic_year_id) DO UPDATE
  SET is_enabled = EXCLUDED.is_enabled,
      is_active = EXCLUDED.is_active,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();

ALTER TABLE campus_course_sections
  ADD COLUMN IF NOT EXISTS campus_course_offering_id UUID;

-- Backfill campus_course_offering_id from legacy rows using current year offerings.
UPDATE campus_course_sections cs
SET campus_course_offering_id = cco.id
FROM campuses c
JOIN institution_academic_years ay
  ON ay.institution_id = c.institution_id
 AND ay.is_current = TRUE
 AND ay.is_active = TRUE
JOIN campus_course_offerings cco
  ON cco.campus_id = c.id
 AND cco.academic_year_id = ay.id
WHERE c.id = cs.campus_id
  AND cco.course_id = cs.course_id
  AND cs.campus_course_offering_id IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'campus_course_sections'
      AND column_name = 'campus_course_offering_id'
      AND is_nullable = 'YES'
  ) THEN
    DELETE FROM campus_course_sections WHERE campus_course_offering_id IS NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'campus_course_sections'
      AND column_name = 'campus_course_offering_id'
      AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE campus_course_sections
      ALTER COLUMN campus_course_offering_id SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_campus_course_sections_offering'
      AND conrelid = 'campus_course_sections'::regclass
  ) THEN
    ALTER TABLE campus_course_sections
      ADD CONSTRAINT fk_campus_course_sections_offering
      FOREIGN KEY (campus_course_offering_id) REFERENCES campus_course_offerings(id) ON DELETE CASCADE;
  END IF;
END $$;

ALTER TABLE campus_course_sections
  DROP CONSTRAINT IF EXISTS campus_course_sections_campus_id_course_id_section_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_campus_course_sections_offering_section
  ON campus_course_sections (campus_course_offering_id, section_name);

CREATE INDEX IF NOT EXISTS idx_campus_course_sections_offering_lookup
  ON campus_course_sections (campus_course_offering_id, is_active, sort_order);
