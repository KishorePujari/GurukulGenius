ALTER TABLE institutions ADD COLUMN IF NOT EXISTS pilot_release text,
  ADD COLUMN IF NOT EXISTS fixture_data boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pilot_launched_at timestamptz;

UPDATE institutions i SET fixture_data=true
WHERE EXISTS (SELECT FROM students s WHERE s.institution_id=i.id AND s.student_email LIKE 'student%@gis.local');

CREATE TABLE IF NOT EXISTS pilot_acceptance (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  release_key text NOT NULL,
  item text NOT NULL,
  reference text NOT NULL CHECK (reference ~ '^[A-Z]{2,12}-[0-9]{1,8}$'),
  approved_by uuid NOT NULL REFERENCES auth_profiles(id),
  approved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id, release_key, item)
);
