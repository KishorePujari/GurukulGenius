INSERT INTO rbac_permissions(permission_code,permission_name,module_code,is_active)
VALUES ('communication.family','Parent-teacher conversations','NOTIFICATIONS',true),
 ('communication.family.group','Section conversations','NOTIFICATIONS',true)
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active)
SELECT c.id,p.id,true FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='COMMUNICATION_DIRECT_MESSAGE' AND p.permission_code IN ('communication.family','communication.family.group')
ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE r.role_code IN ('TEACHER','PARENT') AND p.permission_code IN ('communication.family','communication.family.group')
ON CONFLICT DO NOTHING;

CREATE TABLE family_messages(
 institution_id uuid NOT NULL REFERENCES institutions,
 campus_id uuid NOT NULL REFERENCES campuses,
 room text NOT NULL, id bigint GENERATED ALWAYS AS IDENTITY,
 author uuid NOT NULL REFERENCES auth_profiles, audience uuid[] NOT NULL,
 content bytea NOT NULL, mime text, attachment bytea,
 sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(institution_id,campus_id,room,id),
 CHECK(author=ANY(audience)), CHECK((mime IS NULL)=(attachment IS NULL))
);
CREATE TABLE family_reads(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,room text NOT NULL,id bigint NOT NULL,
 reader uuid NOT NULL REFERENCES auth_profiles, seen_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,room,id,reader),
 FOREIGN KEY(institution_id,campus_id,room,id) REFERENCES family_messages ON DELETE CASCADE
);
CREATE TABLE family_preferences(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 profile_id uuid NOT NULL REFERENCES auth_profiles, direct_alerts boolean NOT NULL, group_alerts boolean NOT NULL,
 PRIMARY KEY(institution_id,campus_id,profile_id)
);
CREATE TABLE family_discussions(
 institution_id uuid NOT NULL REFERENCES institutions,campus_id uuid NOT NULL REFERENCES campuses,
 room text NOT NULL, replies boolean NOT NULL,
 PRIMARY KEY(institution_id,campus_id,room)
);
