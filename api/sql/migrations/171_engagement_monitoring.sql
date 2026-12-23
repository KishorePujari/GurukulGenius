ALTER TABLE intervention_home
  ADD COLUMN IF NOT EXISTS teacher_check timestamptz,
  ADD COLUMN IF NOT EXISTS flagged_at timestamptz,
  ADD COLUMN IF NOT EXISTS contacted_at timestamptz,
  ADD COLUMN IF NOT EXISTS contacted_by uuid REFERENCES auth_profiles;
CREATE INDEX IF NOT EXISTS intervention_teacher_checks ON intervention_home(teacher_check,institution_id,plan)
  WHERE teacher_check IS NOT NULL;
CREATE OR REPLACE FUNCTION intervention_teacher_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.finished_at IS NOT NULL THEN
    NEW.teacher_check := NULL;
  ELSIF NEW.kind IN ('request','practice') THEN
    NEW.teacher_check := (NEW.due+4+time '08:00') AT TIME ZONE 'Asia/Kolkata';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS intervention_teacher_schedule ON intervention_home;
CREATE TRIGGER intervention_teacher_schedule BEFORE INSERT OR UPDATE OF finished_at ON intervention_home
  FOR EACH ROW EXECUTE FUNCTION intervention_teacher_schedule();
UPDATE intervention_home h SET teacher_check=(h.due+4+time '08:00') AT TIME ZONE 'Asia/Kolkata'
  FROM planning_interventions p WHERE h.institution_id=p.institution_id AND h.plan=p.id AND p.closed_at IS NULL
  AND h.kind IN ('request','practice') AND h.finished_at IS NULL AND h.teacher_check IS NULL AND h.flagged_at IS NULL
  AND h.due+4 >= (now() AT TIME ZONE 'Asia/Kolkata')::date;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,default_enabled,default_user_editable)
VALUES ('HOME_FOLLOWUP','Parent engagement follow-up','Outstanding parent responses and home practice','ACADEMIC_PLANNING',true,true)
ON CONFLICT(notification_code) DO NOTHING;
