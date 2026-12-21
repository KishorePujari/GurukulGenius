INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('TIMETABLE','Academic Calendar and Timetable','ACADEMICS','Teaching schedules, calendar and substitutions',36)
ON CONFLICT(feature_code) DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'TIMETABLE','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='TIMETABLE' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active,created_at,updated_at)
VALUES ('timetable.view','View timetable and calendar','ACADEMICS',true,now(),now()),
       ('timetable.manage','Manage timetables, calendar and cover','ACADEMICS',true,now(),now())
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='TIMETABLE' AND p.permission_code IN ('timetable.view','timetable.manage')
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id,is_active,created_at,updated_at)
SELECT r.id,p.id,true,now(),now() FROM roles r CROSS JOIN rbac_permissions p
WHERE p.permission_code IN ('timetable.view','timetable.manage') AND
 (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL')
 OR (p.permission_code='timetable.view' AND r.role_code IN ('TEACHER','PARENT','STUDENT','CHAIRMAN_FOUNDER')))
ON CONFLICT(role_id,permission_id) DO NOTHING;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
VALUES ('TIMETABLE_PUBLISHED','Schedule changes','Timetable and calendar publication','TIMETABLE')
ON CONFLICT(notification_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS academic_schedules (
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 academic_year_id uuid NOT NULL REFERENCES institution_academic_years ON DELETE CASCADE,
 version integer NOT NULL,
 draft jsonb NOT NULL,
 published_version integer,
 published jsonb,
 updated_by uuid NOT NULL REFERENCES auth_profiles,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,academic_year_id)
);
CREATE TABLE IF NOT EXISTS academic_schedule_revisions (
 institution_id uuid NOT NULL,
 campus_id uuid NOT NULL,
 academic_year_id uuid NOT NULL,
 version integer NOT NULL,
 snapshot jsonb NOT NULL,
 published_by uuid NOT NULL REFERENCES auth_profiles,
 published_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,academic_year_id,version),
 FOREIGN KEY(institution_id,campus_id,academic_year_id) REFERENCES academic_schedules ON DELETE CASCADE
);
