INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('fees.report.view','View fee reports','FEES'),('fees.report.export','Export fee reports','FEES'),
 ('fees.reminder.manage','Schedule fee reminders','FEES')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code IN ('fees.report.view','fees.report.export','fees.reminder.manage')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN') AND p.permission_code IN
 ('fees.report.view','fees.report.export','fees.reminder.manage')
ON CONFLICT(role_id,permission_id) DO NOTHING;

ALTER TABLE fee_plans ADD COLUMN parent_id uuid,
 ADD COLUMN schedule text NOT NULL DEFAULT 'Once',
 ADD COLUMN late_rule jsonb, ADD COLUMN remind_days int CHECK(remind_days BETWEEN 1 AND 30),
 ADD FOREIGN KEY(institution_id,campus_id,year_id,parent_id)
 REFERENCES fee_plans(institution_id,campus_id,year_id,id) ON DELETE CASCADE;
CREATE INDEX fee_plan_children ON fee_plans(institution_id,campus_id,parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX fee_automated_plans ON fee_plans(institution_id,campus_id,due)
 WHERE late_rule IS NOT NULL OR remind_days IS NOT NULL;
ALTER TABLE fee_invoices ADD COLUMN next_fee_check date;
CREATE INDEX fee_automated_invoices ON fee_invoices(next_fee_check,institution_id,campus_id)
 WHERE next_fee_check IS NOT NULL;
CREATE TABLE fee_late_charges(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid NOT NULL,
 charged_on date NOT NULL,amount bigint NOT NULL CHECK(amount>0),created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,invoice_id,charged_on),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id)
);
CREATE TABLE fee_reminder_logs(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,invoice_id uuid NOT NULL,
 profile_id uuid NOT NULL REFERENCES auth_profiles,stage text NOT NULL,
 notification_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,invoice_id,profile_id,stage),
 FOREIGN KEY(institution_id,campus_id,invoice_id) REFERENCES fee_invoices(institution_id,campus_id,id)
);
ALTER VIEW fee_balances RENAME TO fee_principal_balances;
CREATE VIEW fee_balances AS
 SELECT b.institution_id,b.campus_id,b.invoice_id,b.student_id,b.discount,b.pending,b.refunded,b.paid,
   b.balance+l.late AS balance,l.late
 FROM fee_principal_balances b CROSS JOIN LATERAL (
   SELECT coalesce(sum(amount),0)::bigint AS late FROM fee_late_charges
   WHERE institution_id=b.institution_id AND campus_id=b.campus_id AND invoice_id=b.invoice_id
 ) l;
