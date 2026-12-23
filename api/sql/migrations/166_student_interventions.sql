CREATE TABLE IF NOT EXISTS planning_interventions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
  year_id uuid NOT NULL REFERENCES institution_academic_years ON DELETE CASCADE,
  section uuid NOT NULL REFERENCES campus_course_sections,
  subject uuid NOT NULL REFERENCES institution_subjects,
  student uuid NOT NULL REFERENCES students ON DELETE CASCADE,
  author uuid NOT NULL REFERENCES auth_profiles,
  details bytea NOT NULL, topic_key bytea NOT NULL, due date NOT NULL,
  version int NOT NULL DEFAULT 1, closed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(institution_id,campus_id,year_id,section,subject,student,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS intervention_open_topic ON planning_interventions
  (institution_id,campus_id,year_id,section,subject,student,topic_key) WHERE closed_at IS NULL;

CREATE TABLE IF NOT EXISTS intervention_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,section uuid NOT NULL,
  subject uuid NOT NULL,student uuid NOT NULL,plan uuid NOT NULL,
  teacher uuid NOT NULL REFERENCES staff, day date NOT NULL,period int NOT NULL CHECK(period BETWEEN 1 AND 20),
  activity bytea NOT NULL,state text NOT NULL DEFAULT 'Planned' CHECK(state IN ('Planned','Completed','Cancelled')),
  FOREIGN KEY(institution_id,campus_id,year_id,section,subject,student,plan)
    REFERENCES planning_interventions(institution_id,campus_id,year_id,section,subject,student,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS intervention_student_slot ON intervention_lessons
  (institution_id,student,day,period) WHERE state<>'Cancelled';
CREATE INDEX IF NOT EXISTS intervention_teacher_slot ON intervention_lessons
  (institution_id,teacher,day,period) WHERE state<>'Cancelled';
CREATE INDEX IF NOT EXISTS intervention_lessons_plan ON intervention_lessons(institution_id,plan);
CREATE TABLE IF NOT EXISTS intervention_reviews (
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,section uuid NOT NULL,
  subject uuid NOT NULL,student uuid NOT NULL,plan uuid NOT NULL,
  revision int NOT NULL,lesson uuid REFERENCES intervention_lessons ON DELETE SET NULL,
  details bytea NOT NULL,author uuid NOT NULL REFERENCES auth_profiles,recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(institution_id,plan,revision),
  FOREIGN KEY(institution_id,campus_id,year_id,section,subject,student,plan)
    REFERENCES planning_interventions(institution_id,campus_id,year_id,section,subject,student,id) ON DELETE CASCADE
);
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,default_enabled,default_user_editable)
VALUES ('LEARNING_SUPPORT','Learning plan updates','New plans, remedial sessions and progress updates','ACADEMIC_PLANNING',true,true)
ON CONFLICT(notification_code) DO NOTHING;
