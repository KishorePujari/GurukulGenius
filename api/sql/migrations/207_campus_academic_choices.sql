ALTER TABLE institutions ADD COLUMN institution_type text;
ALTER TABLE campuses ADD COLUMN boards_configured boolean NOT NULL DEFAULT false;
CREATE TABLE campus_enabled_boards (
  institution_id uuid NOT NULL,
  campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  board_id uuid NOT NULL,
  PRIMARY KEY(institution_id,campus_id,board_id),
  FOREIGN KEY(institution_id,board_id) REFERENCES institution_enabled_boards(institution_id,board_id) ON DELETE CASCADE
);
-- section_name remains the display label for existing readers and historical records.
ALTER TABLE campus_course_sections ADD COLUMN section_code text, ADD COLUMN section_title text;
CREATE UNIQUE INDEX section_code_per_offering ON campus_course_sections
  (campus_course_offering_id,lower(section_code)) WHERE section_code IS NOT NULL;
CREATE UNIQUE INDEX section_title_per_offering ON campus_course_sections
  (campus_course_offering_id,lower(section_title)) WHERE section_title IS NOT NULL;
