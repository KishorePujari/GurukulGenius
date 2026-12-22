CREATE TABLE fee_merchant_credentials (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id),
 alias text NOT NULL CHECK(alias ~ '^[a-z][a-z0-9_-]{0,39}$' AND alias NOT IN ('legacy','inherit','blocked')),
 mode text NOT NULL CHECK(mode IN ('test','live')),
 fingerprint text NOT NULL,
 key_suffix text NOT NULL,
 encrypted bytea,
 state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Active','Rejected','Retired')),
 proposed_by uuid NOT NULL REFERENCES auth_accounts(id),
 proposed_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by uuid REFERENCES auth_accounts(id),
 reviewed_at timestamptz,
 CHECK(proposed_by IS DISTINCT FROM reviewed_by),
 CHECK((state IN ('Active','Pending'))=(encrypted IS NOT NULL))
);
CREATE UNIQUE INDEX fee_merchant_alias ON fee_merchant_credentials(institution_id,alias) WHERE state<>'Rejected';
CREATE UNIQUE INDEX fee_merchant_key ON fee_merchant_credentials(fingerprint) WHERE state IN ('Pending','Active');
CREATE INDEX fee_due_merchant ON fee_payment_intents(next_check,institution_id,mode) WHERE status='Pending';
