INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('transport.operate','Operate assigned trips','TRANSPORT') ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='TRANSPORT_MANAGEMENT' AND p.permission_code='transport.operate'
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('DRIVER','ATTENDANT') AND p.permission_code='transport.operate')
 OR (r.role_code IN ('PARENT','STUDENT','DRIVER','ATTENDANT') AND p.permission_code='transport.view')
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS transport_vehicles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,registration text NOT NULL,
 seats integer NOT NULL CHECK(seats>0),documents jsonb NOT NULL,active boolean NOT NULL,
 UNIQUE(institution_id,registration), UNIQUE(institution_id,campus_id,id)
);
CREATE TABLE IF NOT EXISTS transport_routes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,name text NOT NULL,
 vehicle uuid NOT NULL,driver uuid NOT NULL REFERENCES auth_profiles,attendant uuid REFERENCES auth_profiles,
 licence date NOT NULL,stops jsonb NOT NULL,active boolean NOT NULL DEFAULT true,
 UNIQUE(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,vehicle) REFERENCES transport_vehicles(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS transport_vehicle_route ON transport_routes(institution_id,vehicle) WHERE active;
CREATE UNIQUE INDEX IF NOT EXISTS transport_driver_route ON transport_routes(institution_id,driver) WHERE active;
CREATE UNIQUE INDEX IF NOT EXISTS transport_attendant_route ON transport_routes(institution_id,attendant) WHERE active;
CREATE TABLE IF NOT EXISTS transport_riders(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,route_id uuid NOT NULL,
 student_id uuid NOT NULL REFERENCES students ON DELETE CASCADE,stop text NOT NULL,
 direction text NOT NULL CHECK(direction IN ('Pickup','Drop','Both')),
 PRIMARY KEY(institution_id,campus_id,student_id),
 FOREIGN KEY(institution_id,campus_id,route_id) REFERENCES transport_routes(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS transport_rider_lookup ON transport_riders(institution_id,campus_id,route_id);
CREATE TABLE IF NOT EXISTS transport_trips(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,route_id uuid NOT NULL,
 direction text NOT NULL CHECK(direction IN ('Pickup','Drop')),snapshot jsonb NOT NULL,roster jsonb NOT NULL,
 started timestamptz NOT NULL DEFAULT now(),ended timestamptz,delay integer NOT NULL DEFAULT 0,
 position jsonb,located timestamptz,UNIQUE(institution_id,campus_id,id),
 FOREIGN KEY(institution_id,campus_id,route_id) REFERENCES transport_routes(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS transport_active_trip ON transport_trips(institution_id,campus_id,route_id) WHERE ended IS NULL;
CREATE INDEX IF NOT EXISTS transport_history ON transport_trips(institution_id,campus_id,started DESC);
CREATE TABLE IF NOT EXISTS transport_events(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,trip_id uuid NOT NULL,student_id uuid NOT NULL,
 mark text NOT NULL CHECK(mark IN ('Boarded','Alighted','Absent')),actor uuid NOT NULL REFERENCES auth_profiles,
 recorded timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(institution_id,campus_id,trip_id,student_id,mark),
 FOREIGN KEY(institution_id,campus_id,trip_id) REFERENCES transport_trips(institution_id,campus_id,id) ON DELETE CASCADE
);
