-- Support scoped enrollment checks without deleting or renumbering legacy rows.
CREATE INDEX student_current_roll_lookup ON student_academic_details
  (institution_id,campus_id,academic_year_id,upper(btrim(roll_number)),campus_course_section_id,course_id)
  WHERE is_current AND is_active;
CREATE INDEX student_admission_lookup ON students (institution_id,upper(btrim(admission_number)));
