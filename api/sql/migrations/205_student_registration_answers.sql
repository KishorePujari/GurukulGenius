-- Configuration is shared; application answers remain inside application_cipher.
INSERT INTO student_registration_fields(field_key,label,input_type,stage,recommendation,sensitive,regions) VALUES
 ('documents.birth','Birth proof','document','Admission','Optional',true,'{IN}'),
 ('documents.guardian','Guardian proof','document','Admission','Optional',true,'{IN}'),
 ('documents.school','Previous school records','document','Admission','Conditional',true,'{IN}');

CREATE TABLE student_registration_answers (
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students ON DELETE CASCADE,
  revision integer NOT NULL CHECK(revision>0),
  answers_cipher bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id,campus_id,student_id)
);
