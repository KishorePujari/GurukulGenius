INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('students.transfer','Request campus transfer','STUDENTS'),
 ('students.transfer.approve','Review campus transfers','STUDENTS')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='STUDENT_MANAGEMENT' AND p.permission_code IN ('students.transfer','students.transfer.approve')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN') AND p.permission_code='students.transfer')
 OR (r.role_code='SUPER_ADMIN' AND p.permission_code='students.transfer.approve')
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE student_campus_transfers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses, destination uuid NOT NULL REFERENCES campuses,
 student_id uuid NOT NULL REFERENCES students, source_snapshot jsonb NOT NULL, placement jsonb,
 requested_by uuid NOT NULL REFERENCES auth_profiles, requested_at timestamptz NOT NULL DEFAULT now(),
 reason text NOT NULL, state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Approved','Rejected','Cancelled')),
 decided_by uuid REFERENCES auth_profiles, decided_at timestamptz, decision_note text,
 dues bigint NOT NULL DEFAULT 0 CHECK(dues>=0), credit bigint NOT NULL DEFAULT 0 CHECK(credit>=0),
 CHECK(campus_id<>destination), CHECK((state='Pending')=(decided_by IS NULL)),
 CHECK(state<>'Approved' OR (requested_by<>decided_by AND placement IS NOT NULL))
);
CREATE UNIQUE INDEX one_pending_transfer ON student_campus_transfers(institution_id,student_id) WHERE state='Pending';
CREATE INDEX transfer_queue ON student_campus_transfers(institution_id,campus_id,state,requested_at DESC);
ALTER TABLE fee_plans ADD COLUMN transfer_id uuid REFERENCES student_campus_transfers;
CREATE TABLE student_transfer_dues(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,destination uuid NOT NULL,
 transfer_id uuid NOT NULL REFERENCES student_campus_transfers,
 invoice_id uuid PRIMARY KEY, replacement uuid NOT NULL UNIQUE, amount bigint NOT NULL CHECK(amount>0),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,destination,replacement) REFERENCES fee_invoices(institution_id,campus_id,id)
);
CREATE INDEX transfer_dues_request ON student_transfer_dues(institution_id,transfer_id);
ALTER VIEW fee_balances RENAME TO fee_before_transfers;
CREATE VIEW fee_balances AS SELECT b.institution_id,b.campus_id,b.invoice_id,b.student_id,
 b.discount,b.pending,b.refunded,b.paid,CASE WHEN d.invoice_id IS NULL THEN b.balance ELSE 0 END AS balance,
 b.late,b.cancelled,b.refunding,d.invoice_id IS NOT NULL AS transferred
 FROM fee_before_transfers b LEFT JOIN student_transfer_dues d
 ON d.institution_id=b.institution_id AND d.campus_id=b.campus_id AND d.invoice_id=b.invoice_id;

CREATE TABLE student_transfer_credits(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,student_id uuid NOT NULL REFERENCES students,
 transfer_id uuid NOT NULL REFERENCES student_campus_transfers,amount bigint NOT NULL CHECK(amount<>0),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(transfer_id,campus_id)
);
CREATE INDEX transfer_credit_student ON student_transfer_credits(institution_id,campus_id,student_id);
CREATE TRIGGER protect_books BEFORE INSERT OR UPDATE OR DELETE ON student_transfer_credits
 FOR EACH ROW EXECUTE FUNCTION guard_book_day();
CREATE VIEW student_credit_statement AS
 SELECT id,institution_id,campus_id,student_id,kind,amount,method,reference,created_at,invoice_id,note FROM fee_credits
 UNION ALL SELECT id,institution_id,campus_id,student_id,'Transfer',amount,'Internal',transfer_id::text,
 created_at,NULL::uuid,'Campus transfer' FROM student_transfer_credits;
ALTER VIEW operating_journal RENAME TO journal_before_campus_transfers;
CREATE VIEW operating_journal AS SELECT * FROM journal_before_campus_transfers
 UNION ALL SELECT institution_id,campus_id,(created_at AT TIME ZONE 'Asia/Kolkata')::date,id::text,'Campus transfer',
 CASE WHEN amount<0 THEN 'Student credit' ELSE 'Inter-campus clearing' END,
 CASE WHEN amount>0 THEN 'Student credit' ELSE 'Inter-campus clearing' END,abs(amount),0::bigint,0::bigint
 FROM student_transfer_credits;
