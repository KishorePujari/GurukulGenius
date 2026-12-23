ALTER TABLE compatibility_checks
  ADD COLUMN IF NOT EXISTS risk jsonb,
  ADD COLUMN IF NOT EXISTS exclusions jsonb NOT NULL DEFAULT '[]'::jsonb;
