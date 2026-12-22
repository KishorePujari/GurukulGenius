ALTER TABLE fee_plans ADD COLUMN special boolean NOT NULL DEFAULT false;
CREATE TABLE fee_special_collections(
 institution_id uuid NOT NULL, campus_id uuid NOT NULL,year_id uuid NOT NULL,
 plan_id uuid PRIMARY KEY,circular_id uuid NOT NULL UNIQUE REFERENCES circulars(id),
 capacity int NOT NULL CHECK(capacity>0),sections uuid[] NOT NULL,
 event_date date NOT NULL,deadline timestamptz NOT NULL,
 UNIQUE(institution_id,campus_id,year_id,plan_id),
 FOREIGN KEY(institution_id,campus_id,year_id,plan_id) REFERENCES fee_plans(institution_id,campus_id,year_id,id)
);
CREATE TABLE fee_registrations(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,
 plan_id uuid NOT NULL, student_id uuid NOT NULL REFERENCES students(id),
 profile_id uuid NOT NULL REFERENCES auth_profiles(id),consent boolean NOT NULL,
 responded_at timestamptz NOT NULL DEFAULT now(),invoice_id uuid UNIQUE,
 PRIMARY KEY(institution_id,campus_id,plan_id,student_id),
 FOREIGN KEY(institution_id,campus_id,year_id,plan_id) REFERENCES fee_special_collections(institution_id,campus_id,year_id,plan_id),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id),
 CHECK(NOT consent OR invoice_id IS NOT NULL)
);
CREATE VIEW fee_registration_status AS
 SELECT r.*,t.mode,t.created_at AS started,
 CASE WHEN NOT r.consent THEN 'Declined' WHEN t.status='Paid' THEN 'Confirmed'
 WHEN t.status='Pending' THEN 'Reserved' ELSE coalesce(t.status,'Expired') END AS status
 FROM fee_registrations r LEFT JOIN LATERAL (
 SELECT status,mode,created_at FROM fee_payment_intents
 WHERE institution_id=r.institution_id AND campus_id=r.campus_id AND invoice_id=r.invoice_id
 ORDER BY created_at DESC,id DESC LIMIT 1) t ON true;
