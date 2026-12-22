INSERT INTO roles(role_code,role_name,role_scope) VALUES ('HEALTH_OFFICER','Health Officer','CAMPUS') ON CONFLICT DO NOTHING;
INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('HEALTH_RECORDS','School Health','HEALTH','Medical records, visits and medication',79) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'HEALTH_RECORDS','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='HEALTH_RECORDS' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('health.view','View scoped medical records','HEALTH'),
 ('health.update','Maintain clinical profile and emergency contacts','HEALTH'),
 ('health.manage','Record infirmary visits and medication','HEALTH'),
 ('health.consent','Respond to medication requests for a linked child','HEALTH') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='HEALTH_RECORDS' AND p.permission_code IN ('health.view','health.update','health.manage','health.consent')
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('HEALTH_OFFICER','HEALTH_ADMIN','SUPER_ADMIN') AND p.permission_code IN ('health.view','health.update','health.manage'))
 OR (r.role_code='PARENT' AND p.permission_code IN ('health.view','health.consent')) ON CONFLICT DO NOTHING;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
VALUES ('HEALTH_UPDATE','School Health','Private update available','HEALTH_RECORDS') ON CONFLICT DO NOTHING;

ALTER TABLE student_health ADD COLUMN IF NOT EXISTS intake_cipher bytea;
CREATE TABLE school_health_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id),
 campus_id uuid NOT NULL REFERENCES campuses(id),
 student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('profile','visit','close','order','consent','revoke','dose','cancel')),
 ref uuid,
 ciphertext bytea NOT NULL,
 actor uuid NOT NULL REFERENCES auth_profiles(id),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(institution_id,campus_id,student_id,id),
 FOREIGN KEY(institution_id,campus_id,student_id,ref) REFERENCES school_health_events(institution_id,campus_id,student_id,id),
 CHECK ((ref IS NULL) = (kind IN ('profile','visit','order')))
);
CREATE INDEX health_history ON school_health_events(institution_id,campus_id,student_id,recorded_at DESC);
CREATE UNIQUE INDEX health_terminal ON school_health_events(ref) WHERE kind IN ('close','dose','cancel','revoke');
CREATE UNIQUE INDEX health_consent ON school_health_events(ref) WHERE kind='consent';
