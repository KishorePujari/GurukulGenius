CREATE TABLE IF NOT EXISTS library_resources (
  institution_id uuid NOT NULL, campus_id uuid NOT NULL, title_id uuid NOT NULL,
  audience text NOT NULL CHECK(audience IN ('Campus','Staff','Section')),
  section_id uuid REFERENCES campus_course_sections(id) ON DELETE CASCADE,
  url text, document bytea, active boolean NOT NULL DEFAULT true,
  updated_by uuid NOT NULL REFERENCES auth_profiles, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(institution_id,campus_id,title_id),
  FOREIGN KEY(institution_id,campus_id,title_id) REFERENCES library_titles(institution_id,campus_id,id) ON DELETE CASCADE,
  CHECK ((audience='Section')=(section_id IS NOT NULL)),
  CHECK ((url IS NULL)<>(document IS NULL)),
  CHECK (octet_length(document)<=5242880)
);
CREATE TABLE IF NOT EXISTS library_reading (
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,title_id uuid NOT NULL,
  student_id uuid NOT NULL REFERENCES students ON DELETE CASCADE,
  percentage smallint CHECK(percentage BETWEEN 0 AND 100),revision int NOT NULL DEFAULT 0,
  started_at timestamptz,completed_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now(),
  recommendation text,recommended_by uuid REFERENCES auth_profiles,recommended_at timestamptz,
  PRIMARY KEY(institution_id,campus_id,student_id,title_id),
  FOREIGN KEY(institution_id,campus_id,title_id) REFERENCES library_titles(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS library_reading_title ON library_reading(institution_id,campus_id,title_id);
CREATE TABLE IF NOT EXISTS library_usage (
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,title_id uuid NOT NULL,opens bigint NOT NULL DEFAULT 0,
  PRIMARY KEY(institution_id,campus_id,title_id),
  FOREIGN KEY(institution_id,campus_id,title_id) REFERENCES library_titles(institution_id,campus_id,id) ON DELETE CASCADE
);
