ALTER TABLE attendance_sessions ADD COLUMN IF NOT EXISTS sync_request_id uuid;
CREATE TABLE IF NOT EXISTS private_school_drafts (
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid REFERENCES campuses ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('homework','message')),
  revision uuid NOT NULL,
  content bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(institution_id,profile_id,kind)
);
