CREATE UNIQUE INDEX IF NOT EXISTS giving_pledge_scope ON giving_pledges(institution_id,campus_id,id);
CREATE TABLE IF NOT EXISTS giving_payments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL,campus_id uuid NOT NULL,pledge uuid NOT NULL,
 amount bigint NOT NULL CHECK(amount>=100), merchant text NOT NULL,merchant_key text NOT NULL,
 mode text NOT NULL CHECK(mode IN ('test','live')),provider text UNIQUE,gateway_payment text UNIQUE,
 status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Paid','Test paid','Expired','Cancelled','Review')),
 actor uuid NOT NULL,account uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 next_check timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,pledge) REFERENCES giving_pledges(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS giving_one_payment ON giving_payments(institution_id,campus_id,pledge)
 WHERE status IN ('Pending','Review','Paid');
CREATE INDEX IF NOT EXISTS giving_payment_history ON giving_payments(institution_id,campus_id,pledge,created_at DESC);
CREATE INDEX IF NOT EXISTS giving_payment_due ON giving_payments(next_check) WHERE status='Pending';

CREATE TABLE IF NOT EXISTS giving_receipts(
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE, institution_id uuid NOT NULL,campus_id uuid NOT NULL,
 pledge uuid PRIMARY KEY,day date NOT NULL,received_at timestamptz NOT NULL,amount bigint NOT NULL CHECK(amount>0),
 school text NOT NULL,campus text NOT NULL,donor text NOT NULL,campaign text NOT NULL,kind text NOT NULL,
 method text NOT NULL,reference text NOT NULL,posted boolean NOT NULL DEFAULT true,
 FOREIGN KEY(institution_id,campus_id,pledge) REFERENCES giving_pledges(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS giving_receipts_day ON giving_receipts(institution_id,day,campus_id);
CREATE OR REPLACE VIEW giving_receipt_source AS
 SELECT p.institution_id,p.campus_id,p.id AS pledge,(p.received_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
 p.received_at,p.amount,i.name AS school,c.name AS campus,d.label AS donor,g.title AS campaign,g.kind,p.method,p.reference
 FROM giving_pledges p JOIN institutions i ON i.id=p.institution_id
 JOIN campuses c ON c.id=p.campus_id AND c.institution_id=p.institution_id
 JOIN giving_campaigns g ON g.id=p.campaign AND g.institution_id=p.institution_id AND g.campus_id=p.campus_id
 JOIN giving_donors d ON d.id=p.donor AND d.institution_id=p.institution_id AND d.campus_id=p.campus_id
 WHERE p.state='Received';

-- Historical receipts inside closed years are retained without restating closed books.
INSERT INTO giving_receipts(institution_id,campus_id,pledge,day,received_at,amount,school,campus,donor,campaign,kind,method,reference,posted)
 SELECT s.*,NOT EXISTS(SELECT FROM book_years b WHERE b.institution_id=s.institution_id AND b.reopened_at IS NULL AND b.ending>=s.day)
 FROM giving_receipt_source s WHERE NOT EXISTS(SELECT FROM giving_receipts r WHERE r.pledge=s.pledge)
 ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION issue_giving_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.state='Received' THEN
   INSERT INTO giving_receipts(institution_id,campus_id,pledge,day,received_at,amount,school,campus,donor,campaign,kind,method,reference)
   SELECT * FROM giving_receipt_source WHERE institution_id=NEW.institution_id AND campus_id=NEW.campus_id AND pledge=NEW.id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Missing receipt source'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS giving_issue ON giving_pledges;
CREATE TRIGGER giving_issue AFTER INSERT OR UPDATE OF state ON giving_pledges FOR EACH ROW EXECUTE FUNCTION issue_giving_receipt();
DROP TRIGGER IF EXISTS protect_books ON giving_receipts;
CREATE TRIGGER protect_books BEFORE INSERT OR UPDATE OR DELETE ON giving_receipts FOR EACH ROW EXECUTE FUNCTION guard_book_day();

DO $$ BEGIN
 IF to_regclass('operating_before_giving') IS NULL THEN
   ALTER VIEW operating_journal RENAME TO operating_before_giving;
 END IF;
END $$;
CREATE OR REPLACE VIEW operating_journal AS SELECT * FROM operating_before_giving
 UNION ALL SELECT institution_id,campus_id,day,'GIV-'||number,campaign,
 CASE method WHEN 'Razorpay' THEN 'Gateway clearing' WHEN 'Cash' THEN 'Cash' ELSE 'Bank' END,
 CASE kind WHEN 'Sponsorship' THEN 'Sponsorship income' ELSE 'Donation income' END,amount,amount,0::bigint
 FROM giving_receipts WHERE posted;
