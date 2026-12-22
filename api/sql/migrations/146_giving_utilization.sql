ALTER TABLE giving_campaigns ADD COLUMN IF NOT EXISTS restriction text;
UPDATE giving_campaigns SET restriction='Scholarships' WHERE kind='Scholarship' AND restriction IS NULL;

CREATE TABLE IF NOT EXISTS giving_spending(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,campaign uuid NOT NULL,
 bill_id uuid PRIMARY KEY,student uuid REFERENCES students(id),
 FOREIGN KEY(institution_id,campus_id,campaign) REFERENCES giving_campaigns(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,bill_id) REFERENCES expense_bills(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS giving_spend_scope ON giving_spending(institution_id,campus_id,campaign);
CREATE TABLE IF NOT EXISTS giving_certificates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,campaign uuid NOT NULL,
 issued_by uuid NOT NULL REFERENCES auth_profiles,issued_at timestamptz NOT NULL DEFAULT now(),
 snapshot jsonb NOT NULL,
 FOREIGN KEY(institution_id,campus_id,campaign) REFERENCES giving_campaigns(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS giving_certificate_scope ON giving_certificates(institution_id,campus_id,campaign,number DESC);
