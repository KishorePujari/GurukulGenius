-- Institution-wide configuration only. Never store student responses in this table.
CREATE TABLE student_registration_designs (
  institution_id uuid PRIMARY KEY REFERENCES institutions ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision>0),
  published_revision integer NOT NULL DEFAULT 0 CHECK (published_revision BETWEEN 0 AND revision),
  draft jsonb,
  published jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(published)='array'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES auth_accounts,
  CHECK (draft IS NULL OR jsonb_typeof(draft)='array')
);
