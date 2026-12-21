CREATE TABLE IF NOT EXISTS subscription_rates (
 institution_id uuid PRIMARY KEY REFERENCES institution_licenses(institution_id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 setup_paise integer NOT NULL CHECK(setup_paise>=0),
 student_paise integer NOT NULL CHECK(student_paise>=0),
 annual_paise integer NOT NULL CHECK(annual_paise>=0),
 version integer NOT NULL DEFAULT 1,
 updated_by uuid NOT NULL REFERENCES auth_profiles,
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- A renewal or plan change requires explicit review before reusing rates.
CREATE OR REPLACE FUNCTION pause_changed_subscription() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE subscription_rates SET enabled=false,version=version+1,updated_at=now()
    WHERE institution_id=NEW.institution_id AND enabled;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS pause_billing ON institution_licenses;
CREATE TRIGGER pause_billing AFTER UPDATE OF version ON institution_licenses
  FOR EACH ROW WHEN (OLD.version IS DISTINCT FROM NEW.version)
  EXECUTE FUNCTION pause_changed_subscription();

CREATE TABLE IF NOT EXISTS subscription_bills (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institution_licenses(institution_id),
 period date NOT NULL,
 plan_name text NOT NULL,
 students integer NOT NULL CHECK(students>=0),
 student_paise integer NOT NULL CHECK(student_paise>=0),
 setup_paise integer NOT NULL CHECK(setup_paise>=0),
 annual_paise integer NOT NULL CHECK(annual_paise>=0),
 total_paise bigint GENERATED ALWAYS AS (students::bigint*student_paise+setup_paise+annual_paise) STORED,
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz,
 UNIQUE(institution_id,period)
);
CREATE TABLE IF NOT EXISTS subscription_checkouts (
 bill_id uuid NOT NULL REFERENCES subscription_bills,
 institution_id uuid NOT NULL REFERENCES institutions,
 mode text NOT NULL CHECK(mode IN ('test','live')),
 reference uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 provider_id text UNIQUE,
 url text,
 status text NOT NULL DEFAULT 'new',
 checked_at timestamptz,
 PRIMARY KEY(bill_id,mode)
);
CREATE INDEX IF NOT EXISTS outstanding_checkouts ON subscription_checkouts(mode,checked_at) WHERE status<>'paid';
