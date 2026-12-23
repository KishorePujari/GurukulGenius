ALTER TABLE planning_lessons ADD COLUMN IF NOT EXISTS missed_reason text,
  ADD COLUMN IF NOT EXISTS recovery_of uuid;
CREATE UNIQUE INDEX IF NOT EXISTS planning_lesson_identity
  ON planning_lessons(institution_id,campus_id,year_id,section,subject,unit,id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='planning_lessons'::regclass
    AND conname='planning_recovery_source') THEN
    ALTER TABLE planning_lessons ADD CONSTRAINT planning_recovery_source
      FOREIGN KEY(institution_id,campus_id,year_id,section,subject,unit,recovery_of)
      REFERENCES planning_lessons(institution_id,campus_id,year_id,section,subject,unit,id) ON DELETE CASCADE;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS planning_one_recovery ON planning_lessons
  (institution_id,campus_id,year_id,recovery_of) WHERE recovery_of IS NOT NULL AND state<>'Cancelled';
CREATE TABLE IF NOT EXISTS planning_checkpoints(
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
  section uuid NOT NULL,subject uuid NOT NULL,unit uuid NOT NULL,lesson_id uuid NOT NULL,
  revision int NOT NULL,assessed int NOT NULL CHECK(assessed BETWEEN 1 AND 5000),
  support int NOT NULL CHECK(support BETWEEN 0 AND assessed),note text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(), recorded_by uuid NOT NULL REFERENCES auth_profiles,
  PRIMARY KEY(institution_id,campus_id,year_id,lesson_id,revision),
  FOREIGN KEY(institution_id,campus_id,year_id,section,subject,unit,lesson_id)
    REFERENCES planning_lessons(institution_id,campus_id,year_id,section,subject,unit,id) ON DELETE CASCADE
);
