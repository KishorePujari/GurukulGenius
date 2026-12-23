CREATE TABLE navigation_preferences (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id uuid REFERENCES campuses(id) ON DELETE CASCADE,
  profile_id uuid PRIMARY KEY REFERENCES auth_profiles(id) ON DELETE CASCADE,
  pins text[] NOT NULL CHECK (cardinality(pins) <= 5),
  updated_at timestamptz NOT NULL DEFAULT now()
);
