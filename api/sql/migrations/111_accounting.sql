INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('fees.books.export','Export accounting statements','FEES'),
 ('fees.books.close','Close financial years','FEES'),
 ('fees.books.reopen','Reopen financial years','FEES'),
 ('fees.books.documents','Read and attach bill evidence','FEES')
ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code LIKE 'fees.books.%'
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE r.role_code='SUPER_ADMIN'
 AND p.permission_code IN ('fees.books.export','fees.books.close','fees.books.documents')
ON CONFLICT DO NOTHING;

CREATE TABLE book_payroll(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 run_id uuid PRIMARY KEY REFERENCES payroll_runs,day date NOT NULL,
 net bigint NOT NULL CHECK(net>=0),deductions bigint NOT NULL CHECK(deductions>=0),
 posted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX book_payroll_day ON book_payroll(institution_id,day);
ALTER VIEW operating_journal RENAME TO operating_base;
CREATE VIEW operating_journal AS SELECT * FROM operating_base
 UNION ALL SELECT institution_id,campus_id,day,run_id::text||':net','Published payroll','Expense: Payroll',
 'Salary payable',net,0::bigint,net FROM book_payroll WHERE net>0
 UNION ALL SELECT institution_id,campus_id,day,run_id::text||':deductions','Payroll deductions','Expense: Payroll',
 'Deductions payable',deductions,0::bigint,deductions FROM book_payroll WHERE deductions>0;

CREATE TABLE book_schedules(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,template uuid NOT NULL,next_day date NOT NULL,
 active boolean NOT NULL DEFAULT true,creator uuid NOT NULL REFERENCES auth_profiles,maker uuid NOT NULL,
 FOREIGN KEY(institution_id,campus_id,template) REFERENCES expense_bills(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX book_schedule_active ON book_schedules(institution_id,campus_id,template) WHERE active;
CREATE INDEX book_schedule_due ON book_schedules(next_day) WHERE active;
CREATE TABLE book_documents(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,bill_id uuid PRIMARY KEY,
 mime text NOT NULL,encrypted bytea NOT NULL,creator uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(institution_id,campus_id,bill_id) REFERENCES expense_bills(institution_id,campus_id,id)
);
CREATE TABLE book_years(
 institution_id uuid NOT NULL REFERENCES institutions,ending date NOT NULL,
 snapshot jsonb NOT NULL,closed_by uuid NOT NULL REFERENCES auth_profiles,closed_at timestamptz NOT NULL DEFAULT now(),
 reopened_by uuid REFERENCES auth_profiles,reopened_at timestamptz,reason text
);
CREATE UNIQUE INDEX book_year_closed ON book_years(institution_id,ending) WHERE reopened_at IS NULL;

-- Shared posting lock pairs with the exclusive closing lock, including fee and HR writes.
CREATE FUNCTION book_open(school uuid,d date) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock_shared(hashtextextended('books:'||school,0));
 IF EXISTS(SELECT FROM book_years WHERE institution_id=school AND reopened_at IS NULL AND ending>=d) THEN
   RAISE EXCEPTION 'Financial year closed' USING ERRCODE='P6100';
 END IF;
END $$;
CREATE FUNCTION guard_book_day() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r jsonb; d date;
BEGIN
 IF TG_OP='UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN RETURN NEW; END IF;
 FOREACH r IN ARRAY ARRAY[CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,
                            CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END] LOOP
   IF r IS NULL THEN CONTINUE; END IF;
   IF TG_TABLE_NAME='fee_receipt_events' AND r->>'kind'<>'Refund' THEN CONTINUE; END IF;
   d:=coalesce((r->>'day')::date,(r->>'run_month')::date,
       ((r->>'created_at')::timestamptz AT TIME ZONE 'Asia/Kolkata')::date);
   PERFORM book_open((r->>'institution_id')::uuid,d);
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['expense_bills','expense_transfers','expense_budgets','book_payroll',
   'payroll_runs','fee_collections','fee_credits','fee_receipt_events','fee_gateway_lines','fee_settlements','fee_bank_entries']
 LOOP
   EXECUTE format('CREATE TRIGGER protect_books BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION guard_book_day()',t);
 END LOOP;
END $$;
