INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('STRATEGIC_PLANNING','Strategic Planning','GENERAL','Enrollment, workforce and campus expansion simulations',43)
ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'STRATEGIC_PLANNING','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='STRATEGIC_PLANNING' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('dashboard.planning.simulate','Run strategic planning scenarios','GENERAL') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='STRATEGIC_PLANNING' AND p.permission_code='dashboard.planning.simulate' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL')
AND p.permission_code='dashboard.planning.simulate' ON CONFLICT DO NOTHING;
