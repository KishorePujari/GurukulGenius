INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('fees.discount.request','Request concessions','FEES'),('fees.discount.review','Review concessions','FEES'),
 ('fees.refund','Record refunds','FEES'),('fees.reconcile','Reconcile receipts','FEES')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code IN
 ('fees.discount.request','fees.discount.review','fees.refund','fees.reconcile')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('fees.discount.request','fees.discount.review','fees.refund','fees.reconcile')
 AND (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN')
 OR (r.role_code='PRINCIPAL' AND p.permission_code='fees.discount.review')
 OR (r.role_code IN ('PARENT','FEE_COLLECTOR') AND p.permission_code='fees.discount.request'))
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE UNIQUE INDEX IF NOT EXISTS fee_collection_scope ON fee_collections(institution_id,campus_id,invoice_id,id);
CREATE TABLE IF NOT EXISTS fee_concessions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid NOT NULL,
 amount bigint NOT NULL CHECK(amount>0),reason text NOT NULL,requested_by uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now(),decision text CHECK(decision IN ('Approved','Rejected')),
 reviewed_by uuid REFERENCES auth_profiles,reviewed_at timestamptz,review_note text,
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS fee_one_pending ON fee_concessions(institution_id,campus_id,invoice_id) WHERE decision IS NULL;
CREATE INDEX IF NOT EXISTS fee_decisions ON fee_concessions(institution_id,campus_id,invoice_id);
CREATE TABLE IF NOT EXISTS fee_receipt_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid NOT NULL,
 receipt_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('Refund','Matched','Mismatch')),
 amount bigint NOT NULL CHECK(amount>0),reference text NOT NULL,note text NOT NULL,
 created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,invoice_id,receipt_id)
 REFERENCES fee_collections(institution_id,campus_id,invoice_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS fee_event_scope ON fee_receipt_events(institution_id,campus_id,invoice_id,receipt_id);
CREATE UNIQUE INDEX IF NOT EXISTS fee_refund_reference ON fee_receipt_events(institution_id,reference) WHERE kind='Refund';
CREATE UNIQUE INDEX IF NOT EXISTS fee_single_match ON fee_receipt_events(receipt_id) WHERE kind='Matched';

-- Use the same calculation for the cashier, the family and exit clearance.
CREATE OR REPLACE VIEW fee_balances AS
 SELECT i.institution_id,i.campus_id,i.id AS invoice_id,i.student_id,
   d.discount,d.pending,r.refunded,c.collected-r.refunded AS paid,
   p.total-d.discount-c.collected+r.refunded AS balance
 FROM fee_invoices i JOIN fee_plans p ON p.institution_id=i.institution_id AND p.campus_id=i.campus_id AND p.id=i.plan_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(amount),0)::bigint AS collected FROM fee_collections
   WHERE institution_id=i.institution_id AND campus_id=i.campus_id AND invoice_id=i.id) c
 CROSS JOIN LATERAL (SELECT coalesce(sum(amount),0)::bigint AS refunded FROM fee_receipt_events
   WHERE institution_id=i.institution_id AND campus_id=i.campus_id AND invoice_id=i.id AND kind='Refund') r
 CROSS JOIN LATERAL (SELECT coalesce(sum(amount) FILTER(WHERE decision='Approved'),0)::bigint AS discount,
   count(*) FILTER(WHERE decision IS NULL)>0 AS pending FROM fee_concessions
   WHERE institution_id=i.institution_id AND campus_id=i.campus_id AND invoice_id=i.id) d;
