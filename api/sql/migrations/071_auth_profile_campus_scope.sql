CREATE TABLE IF NOT EXISTS auth_profile_campuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES auth_profiles(id) ON DELETE CASCADE,
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, campus_id)
);

CREATE INDEX IF NOT EXISTS idx_auth_profile_campuses_profile
  ON auth_profile_campuses (profile_id, is_active);

CREATE INDEX IF NOT EXISTS idx_auth_profile_campuses_campus
  ON auth_profile_campuses (campus_id, is_active);

