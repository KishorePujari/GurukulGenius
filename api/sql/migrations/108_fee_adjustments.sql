INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('fees.credit.manage','Record and apply student advances','FEES'),
 ('fees.cancel','Cancel invoices and credit payments','FEES'),
 ('fees.refund.approve','Approve online refunds','FEES') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code IN ('fees.credit.manage','fees.cancel','fees.refund.approve')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN') AND p.permission_code IN ('fees.credit.manage','fees.cancel'))
 OR (r.role_code IN ('SUPER_ADMIN','PRINCIPAL') AND p.permission_code='fees.refund.approve')
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE fee_voids(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid PRIMARY KEY,
 reason text NOT NULL,created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id)
);
CREATE TABLE fee_credits(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,year_id uuid NOT NULL REFERENCES institution_academic_years,
 student_id uuid NOT NULL REFERENCES students,invoice_id uuid,
 kind text NOT NULL CHECK(kind IN ('Advance','Cancellation','Applied')),
 amount bigint NOT NULL CHECK(amount<>0 AND ((kind='Applied')=(amount<0))),
 method text NOT NULL,reference text NOT NULL,note text NOT NULL,created_by uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(institution_id,reference),
 CHECK((kind='Advance')=(invoice_id IS NULL)),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id)
);
CREATE INDEX fee_student_credit ON fee_credits(institution_id,campus_id,student_id,created_at DESC);

CREATE TABLE fee_refund_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid NOT NULL,
 receipt_id uuid NOT NULL,amount bigint NOT NULL CHECK(amount>=100),reason text NOT NULL,
 requested_by uuid NOT NULL REFERENCES auth_profiles, reviewed_by uuid REFERENCES auth_profiles,
 state text NOT NULL DEFAULT 'Requested' CHECK(state IN ('Requested','Rejected','Queued','Processing','Processed','Failed','Review')),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 provider_id text UNIQUE,payment_id text,attempts int NOT NULL DEFAULT 0,next_check timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,invoice_id,receipt_id) REFERENCES fee_collections(institution_id,campus_id,invoice_id,id)
);
CREATE UNIQUE INDEX fee_refund_pending ON fee_refund_jobs(institution_id,campus_id,invoice_id)
 WHERE state IN ('Requested','Queued','Processing','Review');
CREATE INDEX fee_refund_queue ON fee_refund_jobs(next_check) WHERE state IN ('Queued','Processing');

ALTER VIEW fee_balances RENAME TO fee_raw_balances;
CREATE VIEW fee_balances AS
 SELECT b.institution_id,b.campus_id,b.invoice_id,b.student_id,b.discount,b.pending,b.refunded,b.paid,
   CASE WHEN v.invoice_id IS NULL THEN b.balance ELSE 0 END AS balance,b.late,
   v.invoice_id IS NOT NULL AS cancelled,
   EXISTS(SELECT FROM fee_refund_jobs j WHERE j.institution_id=b.institution_id AND j.campus_id=b.campus_id
     AND j.invoice_id=b.invoice_id AND j.state IN ('Requested','Queued','Processing','Review')) AS refunding
 FROM fee_raw_balances b LEFT JOIN fee_voids v ON v.institution_id=b.institution_id AND v.campus_id=b.campus_id AND v.invoice_id=b.invoice_id;
ALTER VIEW fee_registration_status RENAME TO fee_raw_registration_status;
CREATE VIEW fee_registration_status AS
 SELECT r.institution_id,r.campus_id,r.year_id,r.plan_id,r.student_id,r.profile_id,r.consent,r.responded_at,
 r.invoice_id,r.mode,r.started,CASE WHEN v.invoice_id IS NULL THEN r.status ELSE 'Cancelled by office' END AS status
 FROM fee_raw_registration_status r LEFT JOIN fee_voids v ON v.institution_id=r.institution_id AND v.campus_id=r.campus_id AND v.invoice_id=r.invoice_id;
