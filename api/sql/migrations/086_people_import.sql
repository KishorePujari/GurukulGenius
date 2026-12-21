CREATE TABLE IF NOT EXISTS people_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
  actor_profile_id uuid NOT NULL REFERENCES auth_profiles ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('students','staff')),
  fingerprint text NOT NULL,
  row_count int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS people_import_history ON people_import_jobs(institution_id,campus_id,kind,completed_at DESC);

-- Keep imported numbers out of legacy display columns. A blind index supports
-- account lookup without decrypting each contact in roster and notification joins.
CREATE TABLE IF NOT EXISTS contact_lookup_key (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  key_bytes bytea NOT NULL DEFAULT gen_random_bytes(32)
);
INSERT INTO contact_lookup_key(singleton) VALUES(true) ON CONFLICT DO NOTHING;
REVOKE ALL ON contact_lookup_key FROM PUBLIC;
CREATE OR REPLACE FUNCTION contact_index(phone text) RETURNS bytea
LANGUAGE sql STABLE STRICT AS $$
  SELECT hmac(convert_to(phone,'UTF8'),key_bytes,'sha256') FROM contact_lookup_key
$$;
ALTER TABLE staff_contacts ADD COLUMN IF NOT EXISTS imported_mobile bytea,
  ADD COLUMN IF NOT EXISTS mobile_lookup bytea;
ALTER TABLE student_parents ADD COLUMN IF NOT EXISTS imported_mobile bytea,
  ADD COLUMN IF NOT EXISTS mobile_lookup bytea;
CREATE INDEX IF NOT EXISTS staff_mobile_lookup ON staff_contacts(mobile_lookup) WHERE mobile_lookup IS NOT NULL;
CREATE INDEX IF NOT EXISTS parent_mobile_lookup ON student_parents(mobile_lookup) WHERE mobile_lookup IS NOT NULL;
