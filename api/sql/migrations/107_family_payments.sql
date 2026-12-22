ALTER TABLE fee_payment_intents
 ADD COLUMN expected_balance bigint,
 ADD COLUMN family_id uuid,
 ADD COLUMN checkout_total bigint,
 ADD UNIQUE(institution_id,campus_id,id),
 ADD FOREIGN KEY(institution_id,campus_id,family_id) REFERENCES fee_payment_intents(institution_id,campus_id,id),
 ADD CHECK(expected_balance IS NULL OR expected_balance>=amount),
 ADD CHECK(checkout_total IS NULL OR (family_id IS NULL AND checkout_total>amount));
CREATE INDEX fee_group_members ON fee_payment_intents(institution_id,campus_id,family_id) WHERE family_id IS NOT NULL;
CREATE INDEX family_open_items ON fee_invoices(institution_id,campus_id,year_id,student_id);
CREATE VIEW fee_receipt_allocations AS
 SELECT id,institution_id,campus_id,invoice_id,amount,method,created_by,created_at,
   CASE WHEN method='Razorpay' THEN split_part(reference,'/',1) ELSE reference END AS reference
 FROM fee_collections;
