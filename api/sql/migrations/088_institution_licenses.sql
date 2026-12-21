INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('LICENSE_MANAGEMENT','Institution Licensing','PLATFORM','Manage school contracts and capacity',35)
ON CONFLICT(feature_code) DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'LICENSE_MANAGEMENT','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='LICENSE_MANAGEMENT' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('licenses.manage','Manage school subscriptions','PLATFORM',true,now(),now())
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='LICENSE_MANAGEMENT' AND p.permission_code='licenses.manage'
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code='COMPANY_CEO' AND p.permission_code='licenses.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS institution_licenses (
 institution_id uuid PRIMARY KEY REFERENCES institutions ON DELETE CASCADE,
 plan_name text NOT NULL,
 trial boolean NOT NULL,
 expires_on date NOT NULL,
 student_limit integer NOT NULL CHECK(student_limit>0),
 campus_limit integer NOT NULL CHECK(campus_limit>0),
 version integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS license_expiry ON institution_licenses(expires_on);

-- Check once per statement, not once per row of an Excel import. Lock in tenant order.
CREATE OR REPLACE FUNCTION check_school_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 school uuid;
 contract institution_licenses%ROWTYPE;
 used bigint;
 previous bigint;
 added bigint;
 max_allowed integer;
BEGIN
 FOR school IN SELECT DISTINCT institution_id FROM new_records ORDER BY institution_id LOOP
   SELECT * INTO contract FROM institution_licenses WHERE institution_id=school FOR UPDATE;
   IF NOT FOUND THEN CONTINUE; END IF;
   previous := 0;
   IF TG_TABLE_NAME='students' THEN
     SELECT count(*) INTO added FROM new_records WHERE institution_id=school AND is_active AND NOT soft_deleted;
     IF TG_OP='UPDATE' THEN
       SELECT count(*) INTO previous FROM old_records WHERE institution_id=school AND is_active AND NOT soft_deleted;
     END IF;
     IF added<=previous THEN CONTINUE; END IF;
     SELECT count(*) INTO used FROM students WHERE institution_id=school AND is_active AND NOT soft_deleted;
     max_allowed := contract.student_limit;
   ELSE
     SELECT count(*) INTO added FROM new_records WHERE institution_id=school AND is_active;
     IF TG_OP='UPDATE' THEN
       SELECT count(*) INTO previous FROM old_records WHERE institution_id=school AND is_active;
     END IF;
     IF added<=previous THEN CONTINUE; END IF;
     SELECT count(*) INTO used FROM campuses WHERE institution_id=school AND is_active;
     max_allowed := contract.campus_limit;
   END IF;
   IF contract.expires_on < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN
     RAISE EXCEPTION 'Subscription expired. Renew before adding capacity.' USING ERRCODE='GG001';
   END IF;
   IF used>max_allowed THEN
     RAISE EXCEPTION 'Subscription limit reached for %. Increase capacity before continuing.',TG_TABLE_NAME USING ERRCODE='GG001';
   END IF;
 END LOOP;
 RETURN NULL;
END $$;
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['students','campuses'] LOOP
   EXECUTE format('DROP TRIGGER IF EXISTS license_insert ON %I',rel);
   EXECUTE format('DROP TRIGGER IF EXISTS license_update ON %I',rel);
   EXECUTE format('CREATE TRIGGER license_insert AFTER INSERT ON %I REFERENCING NEW TABLE AS new_records FOR EACH STATEMENT EXECUTE FUNCTION check_school_capacity()',rel);
   EXECUTE format('CREATE TRIGGER license_update AFTER UPDATE ON %I REFERENCING NEW TABLE AS new_records OLD TABLE AS old_records FOR EACH STATEMENT EXECUTE FUNCTION check_school_capacity()',rel);
 END LOOP;
END $$;
