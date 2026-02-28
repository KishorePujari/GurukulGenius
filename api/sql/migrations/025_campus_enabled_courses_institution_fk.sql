-- 025_campus_enabled_courses_institution_fk.sql
-- Re-aligns campus course mapping to institution-level courses in-place.

CREATE TABLE IF NOT EXISTS campus_enabled_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  course_id UUID NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_id, course_id)
);

DO $$
DECLARE
  fk_name text;
BEGIN
  -- If legacy product_courses exists, remap course_id values to institution_courses ids.
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_courses'
  ) THEN
    UPDATE campus_enabled_courses cec
    SET course_id = ic.id
    FROM campuses c, product_courses pc, institution_courses ic
    WHERE c.id = cec.campus_id
      AND pc.id = cec.course_id
      AND ic.institution_id = c.institution_id
      AND ic.course_code = pc.course_code;

    -- Drop any rows that could not be mapped safely.
    DELETE FROM campus_enabled_courses cec
    WHERE EXISTS (
      SELECT 1
      FROM product_courses pc
      WHERE pc.id = cec.course_id
    );
  END IF;

  -- Drop existing FK on course_id (whatever its name is).
  FOR fk_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'campus_enabled_courses'::regclass
      AND contype = 'f'
      AND conkey = ARRAY[
        (SELECT attnum FROM pg_attribute
         WHERE attrelid = 'campus_enabled_courses'::regclass
           AND attname = 'course_id'
           AND attisdropped = false)
      ]
  LOOP
    EXECUTE format('ALTER TABLE campus_enabled_courses DROP CONSTRAINT IF EXISTS %I', fk_name);
  END LOOP;

  -- Add institution_courses FK.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_campus_enabled_courses_course'
      AND conrelid = 'campus_enabled_courses'::regclass
  ) THEN
    ALTER TABLE campus_enabled_courses
      ADD CONSTRAINT fk_campus_enabled_courses_course
      FOREIGN KEY (course_id) REFERENCES institution_courses(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_campus_enabled_courses_lookup
  ON campus_enabled_courses (campus_id, is_enabled, course_id);
