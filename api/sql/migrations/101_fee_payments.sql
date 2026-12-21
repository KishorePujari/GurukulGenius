INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('fees.pay','Pay linked student invoices online','FEES') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code='fees.pay'
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE r.role_code='PARENT' AND p.permission_code='fees.pay'
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE fee_payment_intents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL,campus_id uuid NOT NULL,
 invoice_id uuid NOT NULL, created_by uuid NOT NULL REFERENCES auth_profiles,
 amount bigint NOT NULL CHECK(amount>=100), mode text NOT NULL CHECK(mode IN ('test','live')),
 provider text, receipt_id uuid,created_at timestamptz NOT NULL DEFAULT now(),
 next_check timestamptz NOT NULL DEFAULT now()+interval '2 minutes',
 updated_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Paid','Test paid','Expired','Cancelled','Review')),
 CHECK((status='Paid')=(receipt_id IS NOT NULL)),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,invoice_id,receipt_id) REFERENCES fee_collections(institution_id,campus_id,invoice_id,id),
 UNIQUE(institution_id,provider)
);
CREATE UNIQUE INDEX fee_single_checkout ON fee_payment_intents(institution_id,campus_id,invoice_id)
 WHERE status IN ('Pending','Review');
CREATE INDEX fee_checkout_history ON fee_payment_intents(institution_id,campus_id,invoice_id,created_at DESC);
CREATE INDEX fee_checkout_queue ON fee_payment_intents(institution_id,mode,next_check) WHERE status='Pending';
