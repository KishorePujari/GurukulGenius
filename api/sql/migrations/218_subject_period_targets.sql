ALTER TABLE institution_course_subject_map ADD COLUMN timetable_target jsonb
  CHECK(timetable_target IS NULL OR jsonb_typeof(timetable_target)='object');
