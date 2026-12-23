ALTER TABLE admission_requests ALTER COLUMN created_by DROP NOT NULL;

CREATE TABLE IF NOT EXISTS admission_portals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 section_id uuid NOT NULL REFERENCES campus_course_sections ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 amount integer NOT NULL CHECK(amount>=0),
 plan uuid REFERENCES fee_plans,
 UNIQUE(institution_id,campus_id,section_id)
);
CREATE TABLE IF NOT EXISTS admission_intakes (
 request_id uuid PRIMARY KEY REFERENCES admission_requests ON DELETE CASCADE,
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 portal_id uuid NOT NULL REFERENCES admission_portals ON DELETE CASCADE,
 digest text NOT NULL UNIQUE,
 amount integer NOT NULL CHECK(amount>=0),
 plan uuid REFERENCES fee_plans,
 reference uuid UNIQUE, merchant text, fingerprint text, started timestamptz, provider text,
 payment text UNIQUE, paid_at timestamptz,
 offered timestamptz, expires timestamptz, accepted timestamptz,
 invoice uuid REFERENCES fee_invoices ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS admission_pending ON admission_intakes(started) WHERE started IS NOT NULL AND paid_at IS NULL;
CREATE TABLE IF NOT EXISTS admission_proofs (
 institution_id uuid NOT NULL, campus_id uuid NOT NULL,
 request_id uuid NOT NULL REFERENCES admission_intakes ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('birth','guardian','school')),
 content bytea NOT NULL, PRIMARY KEY(request_id,kind)
);
