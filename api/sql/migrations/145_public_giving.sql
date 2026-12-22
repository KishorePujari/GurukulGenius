ALTER TABLE giving_campaigns ADD COLUMN IF NOT EXISTS public_code uuid UNIQUE;
ALTER TABLE giving_campaigns ADD COLUMN IF NOT EXISTS monthly boolean NOT NULL DEFAULT false;
ALTER TABLE giving_payments ALTER COLUMN actor DROP NOT NULL, ALTER COLUMN account DROP NOT NULL;

CREATE TABLE IF NOT EXISTS giving_checkouts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,campaign uuid NOT NULL,
 capability text UNIQUE NOT NULL,amount bigint NOT NULL CHECK(amount BETWEEN 100 AND 10000000),
 cycles integer NOT NULL CHECK(cycles IN (1,3,6,12)),organization text,terms text,
 merchant text NOT NULL,merchant_key text NOT NULL,mode text NOT NULL CHECK(mode IN ('live','test')),
 provider text UNIQUE,plan text,url text,donor uuid,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 state text NOT NULL DEFAULT 'Starting',next_check timestamptz DEFAULT now()+interval '2 minutes',
 FOREIGN KEY(institution_id,campus_id,campaign) REFERENCES giving_campaigns(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,donor) REFERENCES giving_donors(institution_id,campus_id,id),
 UNIQUE(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS giving_checkouts_due ON giving_checkouts(next_check) WHERE next_check IS NOT NULL;
CREATE INDEX IF NOT EXISTS giving_checkouts_campaign ON giving_checkouts(institution_id,campus_id,campaign);
ALTER TABLE giving_payments ADD COLUMN IF NOT EXISTS checkout uuid;
CREATE INDEX IF NOT EXISTS giving_checkout_receipts ON giving_payments(institution_id,checkout);
