INSERT INTO roles(role_code,role_name,role_scope) VALUES ('HOSTEL_WARDEN','Hostel Warden','CAMPUS') ON CONFLICT DO NOTHING;
INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('HOSTEL','Hostel','HOSTEL','Residential management and supervision',81) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'HOSTEL','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='HOSTEL' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('hostel.view','View hostel','HOSTEL'),('hostel.manage','Manage rooms, stays and menus','HOSTEL'),
 ('hostel.attendance.view','Read hostel register','HOSTEL'),('hostel.attendance.manage','Record attendance and meals','HOSTEL'),
 ('hostel.supervise','Supervise outings and duty register','HOSTEL'),('hostel.request','Request ward outings','HOSTEL') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='HOSTEL' AND p.module_code='HOSTEL' AND p.permission_code LIKE 'hostel.%' ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','HOSTEL_WARDEN') AND p.permission_code IN
 ('hostel.view','hostel.manage','hostel.attendance.view','hostel.attendance.manage','hostel.supervise'))
 OR (r.role_code IN ('PRINCIPAL','PARENT','STUDENT') AND p.permission_code IN ('hostel.view','hostel.attendance.view'))
 OR (r.role_code='PARENT' AND p.permission_code='hostel.request') ON CONFLICT DO NOTHING;

CREATE TABLE hostel_buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id),
  UNIQUE(institution_id,campus_id,id), name text NOT NULL, warden uuid REFERENCES auth_profiles(id)
);
CREATE UNIQUE INDEX hostel_building_name ON hostel_buildings(institution_id,campus_id,lower(name));
CREATE TABLE hostel_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id),
  UNIQUE(institution_id,campus_id,id), building uuid NOT NULL, name text NOT NULL,
  beds int NOT NULL CHECK(beds BETWEEN 1 AND 100), maintenance boolean NOT NULL DEFAULT false,
  FOREIGN KEY(institution_id,campus_id,building) REFERENCES hostel_buildings(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX hostel_room_name ON hostel_rooms(institution_id,campus_id,building,lower(name));
CREATE TABLE hostel_stays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id),
  UNIQUE(institution_id,campus_id,id), room uuid NOT NULL, bed int NOT NULL CHECK(bed>0),
  student_id uuid NOT NULL REFERENCES students(id), plan text NOT NULL,
  started timestamptz NOT NULL DEFAULT now(), ended timestamptz,
  FOREIGN KEY(institution_id,campus_id,room) REFERENCES hostel_rooms(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX hostel_open_bed ON hostel_stays(institution_id,campus_id,room,bed) WHERE ended IS NULL;
CREATE UNIQUE INDEX hostel_open_student ON hostel_stays(institution_id,student_id) WHERE ended IS NULL;
CREATE TABLE hostel_marks (
  institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id), stay uuid NOT NULL, student_id uuid NOT NULL REFERENCES students(id),
  day date NOT NULL, slot text NOT NULL CHECK(slot IN ('Morning','Evening','Breakfast','Lunch','Snacks','Dinner')),
  status text NOT NULL CHECK(status IN ('Present','Absent','Out','Served')), actor uuid NOT NULL REFERENCES auth_profiles(id),
  recorded timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(institution_id,campus_id,day,student_id,slot),
  FOREIGN KEY(institution_id,campus_id,stay) REFERENCES hostel_stays(institution_id,campus_id,id)
);
CREATE TABLE hostel_outings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id),
  UNIQUE(institution_id,campus_id,id), stay uuid NOT NULL, purpose text NOT NULL, departure timestamptz NOT NULL,
  due timestamptz NOT NULL CHECK(due>departure), requested_by uuid NOT NULL REFERENCES auth_accounts(id),
  state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Approved','Declined','Cancelled','Out','Returned')),
  departed timestamptz, returned timestamptz, created timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(institution_id,campus_id,stay) REFERENCES hostel_stays(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX hostel_open_pass ON hostel_outings(institution_id,campus_id,stay) WHERE state IN ('Pending','Approved','Out');
CREATE INDEX hostel_pass_history ON hostel_outings(institution_id,campus_id,created);
CREATE TABLE hostel_menus (
  institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id), building uuid NOT NULL, day date NOT NULL, slot text NOT NULL,
  menu text NOT NULL, PRIMARY KEY(institution_id,campus_id,building,day,slot), FOREIGN KEY(institution_id,campus_id,building) REFERENCES hostel_buildings(institution_id,campus_id,id)
);
CREATE TABLE hostel_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid NOT NULL REFERENCES campuses(id),
  UNIQUE(institution_id,campus_id,id), building uuid NOT NULL, actor uuid NOT NULL REFERENCES auth_profiles(id),
  kind text NOT NULL, outcome text NOT NULL, recorded timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(institution_id,campus_id,building) REFERENCES hostel_buildings(institution_id,campus_id,id)
);
CREATE INDEX hostel_log_day ON hostel_logs(institution_id,campus_id,building,recorded);
