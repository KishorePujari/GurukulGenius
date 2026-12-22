INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('staff.attendance.manage','Record employee attendance','HR'),
 ('staff.leave.self','Manage own leave','HR'),
 ('payroll.settings.manage','Configure monthly salaries','PAYROLL'),
 ('payroll.process','Prepare payroll runs','PAYROLL'),
 ('payroll.publish','Review and publish payroll','PAYROLL'),
 ('payslip.self.view','View own published payslips','PAYROLL')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c JOIN rbac_permissions p ON
 (c.feature_code='STAFF_MANAGEMENT' AND p.permission_code='staff.attendance.manage') OR
 (c.feature_code='LEAVE_POLICY_MANAGEMENT' AND p.permission_code='staff.leave.self') OR
 (c.feature_code='PAYROLL_MANAGEMENT' AND p.permission_code IN
 ('payroll.settings.manage','payroll.process','payroll.publish','payslip.self.view'))
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE
 (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','HR_ADMIN') AND p.permission_code IN
 ('staff.attendance.manage','payroll.settings.manage','payroll.process')) OR
 (r.role_code IN ('SUPER_ADMIN','PRINCIPAL') AND p.permission_code='payroll.publish') OR
 (r.role_code NOT IN ('STUDENT','PARENT','COMPANY_CEO','COMPANY_ASSOCIATE') AND p.permission_code IN
 ('payslip.self.view','staff.leave.self'))
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE employee_register(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 staff_id uuid NOT NULL REFERENCES staff,work_date date NOT NULL,
 status text NOT NULL CHECK(status IN ('Present','Late','Absent','Half day','Off')),
 version integer NOT NULL DEFAULT 1,marked_by uuid NOT NULL REFERENCES auth_profiles,
 updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(institution_id,staff_id,work_date)
);
CREATE INDEX employee_daily ON employee_register(institution_id,campus_id,work_date);
CREATE TABLE employee_pay_terms(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,staff_id uuid NOT NULL REFERENCES staff,
 effective date NOT NULL,terms bytea NOT NULL,created_by uuid NOT NULL REFERENCES auth_profiles,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX pay_term_lookup ON employee_pay_terms(institution_id,campus_id,staff_id,effective DESC,created_at DESC);
ALTER TABLE payroll_runs ADD COLUMN published_at timestamptz, ADD COLUMN published_by uuid REFERENCES auth_accounts;
ALTER TABLE payroll_run_items ADD COLUMN encrypted_statement bytea;
ALTER TABLE payslips ADD COLUMN recipient_id uuid REFERENCES auth_accounts;
CREATE UNIQUE INDEX staff_monthly_run ON payroll_runs(institution_id,campus_id,run_month)
 WHERE status<>'CANCELLED' AND run_code LIKE 'GG_MONTH_%';
CREATE INDEX staff_leave_dates ON staff_leave_requests(institution_id,staff_id,from_date,to_date)
 WHERE status IN ('PENDING','APPROVED');
