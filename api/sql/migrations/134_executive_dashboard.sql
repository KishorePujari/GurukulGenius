INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('EXECUTIVE_DASHBOARD','Executive Dashboard','GENERAL','Leadership KPIs and campus comparisons',41)
ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'EXECUTIVE_DASHBOARD','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='EXECUTIVE_DASHBOARD' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('dashboard.executive.view','View executive dashboard','GENERAL') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='EXECUTIVE_DASHBOARD' AND p.permission_code='dashboard.executive.view' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL')
 AND p.permission_code='dashboard.executive.view' ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS executive_enrollment ON student_academic_details
 (institution_id,academic_year_id,campus_id,student_id) INCLUDE(admission_date) WHERE is_active;
CREATE INDEX IF NOT EXISTS executive_exams ON exam_cycles
 (institution_id,academic_year_id,campus_id) WHERE state='Published';
CREATE INDEX IF NOT EXISTS executive_invoices ON fee_invoices(institution_id,year_id,campus_id);
