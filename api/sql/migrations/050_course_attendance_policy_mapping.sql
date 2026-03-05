-- 050_course_attendance_policy_mapping.sql
-- Course-level attendance policy mapping (selected from attendance policy master).

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'institution_courses'
      AND column_name = 'attendance_policy_id'
  ) THEN
    ALTER TABLE institution_courses
      ADD COLUMN attendance_policy_id UUID REFERENCES attendance_policies(id) ON DELETE SET NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_institution_courses_attendance_policy
  ON institution_courses (institution_id, attendance_policy_id);

