INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('fees.books.view','View expense books and operating results','FEES'),
 ('fees.books.manage','Submit bills and record payments','FEES'),
 ('fees.books.approve','Approve bills and set budgets','FEES')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code LIKE 'fees.books.%'
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code LIKE 'fees.books.%' AND (r.role_code='SUPER_ADMIN'
 OR (r.role_code='CHAIRMAN_FOUNDER' AND p.permission_code='fees.books.view'))
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE expense_bills(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,day date NOT NULL,category text NOT NULL,
 vendor text NOT NULL,bill text NOT NULL,purpose text NOT NULL,amount bigint NOT NULL CHECK(amount>0),
 maker uuid NOT NULL,created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Approved','Rejected')),
 reviewer uuid REFERENCES auth_profiles,reviewed_at timestamptz,reason text,
 UNIQUE(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX expense_bill_ref ON expense_bills(institution_id,campus_id,lower(vendor),bill) WHERE state<>'Rejected';
CREATE INDEX expense_day ON expense_bills(institution_id,day,campus_id);
CREATE TABLE expense_transfers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,day date NOT NULL,bill_id uuid,
 method text NOT NULL CHECK(method IN ('Bank','Cash','UPI','Petty cash')),
 reference text NOT NULL,amount bigint NOT NULL CHECK(amount>0),
 created_by uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(bill_id IS NOT NULL OR method IN ('Bank','Cash')),
 UNIQUE(institution_id,reference),
 FOREIGN KEY(institution_id,campus_id,bill_id) REFERENCES expense_bills(institution_id,campus_id,id)
);
CREATE INDEX expense_payment ON expense_transfers(institution_id,campus_id,bill_id);
CREATE INDEX expense_transfer_day ON expense_transfers(institution_id,day);
CREATE TABLE expense_budgets(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 day date NOT NULL CHECK(extract(day from day)=1),category text NOT NULL,amount bigint NOT NULL CHECK(amount>0),
 created_by uuid NOT NULL REFERENCES auth_profiles,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,day,category)
);

-- Every source produces one balanced pair. Amounts and signed P&L movements are in paise.
CREATE VIEW operating_journal AS
 SELECT institution_id,campus_id,day,id::text AS source,vendor||' / '||bill AS label,
 'Expense: '||category AS debit,'Vendor payable'::text AS credit,amount,0::bigint AS income,amount AS expense
 FROM expense_bills WHERE state='Approved'
 UNION ALL SELECT t.institution_id,t.campus_id,t.day,t.id::text,
 coalesce(b.vendor||' / '||b.bill,'Float')||' / '||t.reference,
 CASE WHEN t.bill_id IS NULL THEN 'Petty cash' ELSE 'Vendor payable' END,
 CASE WHEN t.method='UPI' THEN 'Bank' ELSE t.method END,t.amount,0,0
 FROM expense_transfers t LEFT JOIN expense_bills b ON b.institution_id=t.institution_id AND b.campus_id=t.campus_id AND b.id=t.bill_id
 UNION ALL SELECT institution_id,campus_id,(created_at AT TIME ZONE 'Asia/Kolkata')::date,id::text,'Receipt',
 CASE method WHEN 'Credit' THEN 'Student credit' WHEN 'Razorpay' THEN 'Gateway clearing'
 WHEN 'Cash' THEN 'Cash' ELSE 'Bank' END,'Fee income',amount,amount,0 FROM fee_collections
 UNION ALL SELECT institution_id,campus_id,(created_at AT TIME ZONE 'Asia/Kolkata')::date,id::text,'Refund',
 'Fee income',CASE WHEN EXISTS (
   SELECT 1 FROM fee_refund_jobs j WHERE j.institution_id=e.institution_id AND j.campus_id=e.campus_id
    AND j.receipt_id=e.receipt_id AND j.provider_id=e.reference AND j.state='Processed'
 ) THEN 'Gateway clearing' ELSE 'Refund clearing' END,amount,-amount,0
 FROM fee_receipt_events e WHERE kind='Refund'
 UNION ALL SELECT institution_id,campus_id,(created_at AT TIME ZONE 'Asia/Kolkata')::date,id::text,kind,
 CASE WHEN kind='Cancellation' THEN 'Fee income' WHEN method='Cash' THEN 'Cash' ELSE 'Bank' END,
 'Student credit',amount,CASE WHEN kind='Cancellation' THEN -amount ELSE 0 END,0
 FROM fee_credits WHERE kind<>'Applied'
 UNION ALL SELECT institution_id,NULL::uuid,day,merchant||':'||entity,'Gateway fee incl. tax',
 'Expense: Gateway','Gateway clearing',fee,0,fee FROM fee_gateway_lines WHERE fee>0
 UNION ALL SELECT institution_id,NULL::uuid,day,merchant||':'||settlement,'Processed payout',
 'Bank transit','Gateway clearing',amount,0,0 FROM fee_settlements WHERE status='processed'
 UNION ALL SELECT institution_id,NULL::uuid,day,merchant||':'||utr,'Settlement credit',
 'Bank','Bank transit',amount,0,0 FROM fee_bank_entries;
