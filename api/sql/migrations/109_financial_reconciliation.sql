INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('fees.finance.view','View institution financial dashboard','FEES'),
 ('fees.finance.manage','Import bank statements and reconcile settlements','FEES'),
 ('fees.finance.close','Review discrepancies and close financial days','FEES')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code IN ('fees.finance.view','fees.finance.manage','fees.finance.close')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE r.role_code='SUPER_ADMIN'
 AND p.permission_code IN ('fees.finance.view','fees.finance.manage','fees.finance.close')
ON CONFLICT(role_id,permission_id) DO NOTHING;

ALTER TABLE fee_payment_intents ADD COLUMN gateway_payment text;
CREATE UNIQUE INDEX fee_gateway_payment ON fee_payment_intents(institution_id,merchant,gateway_payment)
 WHERE gateway_payment IS NOT NULL;
CREATE TABLE fee_gateway_lines(
 institution_id uuid NOT NULL REFERENCES institutions,merchant text NOT NULL,entity text NOT NULL,
 kind text NOT NULL,day date NOT NULL,amount bigint NOT NULL,net bigint NOT NULL,
 fee bigint NOT NULL,tax bigint NOT NULL,settlement text,
 PRIMARY KEY(institution_id,merchant,entity)
);
CREATE INDEX fee_gateway_day ON fee_gateway_lines(institution_id,day);
CREATE INDEX fee_gateway_batch ON fee_gateway_lines(institution_id,merchant,settlement);
CREATE TABLE fee_settlements(
 institution_id uuid NOT NULL REFERENCES institutions,merchant text NOT NULL,settlement text NOT NULL,
 day date NOT NULL,amount bigint NOT NULL,utr text,status text NOT NULL,
 PRIMARY KEY(institution_id,merchant,settlement)
);
CREATE INDEX fee_settlement_day ON fee_settlements(institution_id,day);
CREATE UNIQUE INDEX fee_settlement_utr ON fee_settlements(institution_id,merchant,utr) WHERE utr IS NOT NULL;
CREATE TABLE fee_bank_entries(
 institution_id uuid NOT NULL REFERENCES institutions,merchant text NOT NULL,utr text NOT NULL,
 day date NOT NULL,amount bigint NOT NULL CHECK(amount>0),imported_by uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(institution_id,merchant,utr)
);
CREATE INDEX fee_bank_day ON fee_bank_entries(institution_id,day);
CREATE TABLE fee_finance_notes(
 institution_id uuid NOT NULL REFERENCES institutions,day date NOT NULL,issue text NOT NULL,
 state text NOT NULL CHECK(state IN ('Investigating','Accepted','Reopened')),note text NOT NULL,
 created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX fee_note_day ON fee_finance_notes(institution_id,day,issue,created_at DESC);
CREATE TABLE fee_day_closes(
 institution_id uuid NOT NULL REFERENCES institutions,day date NOT NULL,version text NOT NULL,
 snapshot jsonb NOT NULL,closed_by uuid NOT NULL REFERENCES auth_profiles,closed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,day,version)
);
CREATE INDEX fee_cash_day ON fee_collections(institution_id,created_at);
CREATE INDEX fee_return_day ON fee_receipt_events(institution_id,created_at);
CREATE INDEX fee_advance_day ON fee_credits(institution_id,created_at);
