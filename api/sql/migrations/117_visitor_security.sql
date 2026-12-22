INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('VISITOR_MANAGEMENT','Visitors and campus security','SECURITY','Gate passes, student pickup and campus alerts',78) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'VISITOR_MANAGEMENT','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='VISITOR_MANAGEMENT' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('visitor.view','View campus passes within assigned scope','SECURITY'),
 ('visitor.register','Request visitor appointments','SECURITY'),
 ('visitor.approve','Review campus appointments','SECURITY'),
 ('visitor.gate','Verify gate entry, exit and pickup','SECURITY'),
 ('visitor.manage','Configure gates and review campus logs','SECURITY'),
 ('visitor.alert','Raise and resolve campus emergency alerts','SECURITY'),
 ('pickup.request','Request pickup for a linked child','SECURITY'),
 ('pickup.approve','Review and release assigned students','SECURITY') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='VISITOR_MANAGEMENT' AND (p.permission_code LIKE 'visitor.%' OR p.permission_code IN ('pickup.request','pickup.approve'))
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN') AND (p.permission_code LIKE 'visitor.%' OR p.permission_code='pickup.approve'))
 OR (r.role_code='PRINCIPAL' AND p.permission_code IN ('visitor.view','visitor.approve','visitor.manage','visitor.register','visitor.alert','pickup.approve'))
 OR (r.role_code='SECURITY' AND p.permission_code IN ('visitor.view','visitor.register','visitor.gate','visitor.alert'))
 OR (r.role_code='FRONT_DESK' AND p.permission_code IN ('visitor.view','visitor.register'))
 OR (r.role_code='TEACHER' AND p.permission_code IN ('visitor.view','visitor.register','pickup.approve'))
 OR (r.role_code='PARENT' AND p.permission_code IN ('visitor.view','pickup.request'))
ON CONFLICT DO NOTHING;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code) VALUES
 ('GATE_UPDATE','Gate activity','Visitor approvals and pickup status','VISITOR_MANAGEMENT'),
 ('CAMPUS_EMERGENCY','Campus emergency','Urgent alerts to campus responders','VISITOR_MANAGEMENT')
ON CONFLICT DO NOTHING;

CREATE TABLE visitor_gates(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 id uuid NOT NULL DEFAULT gen_random_uuid(),name text NOT NULL,pickup_from time NOT NULL,
 created_by uuid NOT NULL REFERENCES auth_profiles,PRIMARY KEY(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX visitor_gate_name ON visitor_gates(institution_id,campus_id,lower(name));
CREATE TABLE visitor_passes(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),
 gate_id uuid NOT NULL,kind text NOT NULL,person text NOT NULL,purpose text NOT NULL,host text NOT NULL,
 student_id uuid REFERENCES students,creator uuid NOT NULL REFERENCES auth_profiles,maker uuid NOT NULL REFERENCES auth_accounts,
 reviewer uuid REFERENCES auth_accounts,releaser uuid REFERENCES auth_accounts,
 code uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,starts timestamptz NOT NULL,expires timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Approved','Rejected','Inside','Exited','Released','Collected','Cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),entered_at timestamptz,exited_at timestamptz,version int NOT NULL DEFAULT 1,
 PRIMARY KEY(institution_id,campus_id,id),FOREIGN KEY(institution_id,campus_id,gate_id) REFERENCES visitor_gates,
 CHECK(expires>starts),CHECK((kind='Pickup')=(student_id IS NOT NULL))
);
CREATE UNIQUE INDEX visitor_one_pickup ON visitor_passes(institution_id,campus_id,student_id,((starts AT TIME ZONE 'Asia/Kolkata')::date))
 WHERE student_id IS NOT NULL AND state NOT IN ('Cancelled','Rejected');
CREATE INDEX visitor_recent ON visitor_passes(institution_id,campus_id,created_at DESC);
CREATE INDEX visitor_active ON visitor_passes(institution_id,campus_id,state,expires) WHERE state IN ('Inside','Released','Pending');
CREATE INDEX visitor_collected ON visitor_passes(institution_id,campus_id,exited_at) WHERE state='Collected';
CREATE INDEX visitor_mine ON visitor_passes(institution_id,campus_id,creator,created_at DESC);
CREATE TABLE visitor_events(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,pass_id uuid NOT NULL,version int NOT NULL,
 actor uuid NOT NULL REFERENCES auth_profiles,action text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,pass_id,version),
 FOREIGN KEY(institution_id,campus_id,pass_id) REFERENCES visitor_passes
);
CREATE TABLE campus_incidents(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 id uuid NOT NULL DEFAULT gen_random_uuid(),kind text NOT NULL,location text NOT NULL,
 creator uuid NOT NULL REFERENCES auth_profiles,created_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz,resolved_by uuid REFERENCES auth_profiles,
 PRIMARY KEY(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX campus_incident_open ON campus_incidents(institution_id,campus_id,kind,lower(location)) WHERE resolved_at IS NULL;
