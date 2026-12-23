CREATE TABLE IF NOT EXISTS academic_year_setups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 source_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 target_id uuid NOT NULL REFERENCES institution_academic_years(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL REFERENCES auth_profiles(id),
 fingerprint text NOT NULL,
 summary jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 committed_at timestamptz,
 CHECK(source_id<>target_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS academic_setup_once ON academic_year_setups(institution_id,campus_id,target_id)
 WHERE committed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS academic_setup_expiry ON academic_year_setups(institution_id,campus_id,created_at)
 WHERE committed_at IS NULL;
