INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('SUPPORT_TICKETING','Grievance and Helpdesk','SUPPORT','Campus support tickets and feedback',39) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'SUPPORT_TICKETING','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='SUPPORT_TICKETING' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('support.ticket.view','View helpdesk','SUPPORT'),('support.create','Create tickets','SUPPORT'),
 ('support.update','Reply to tickets','SUPPORT'),('support.ticket.manage','Manage all campus queues and escalations','SUPPORT'),
 ('support.queue.academics','Handle academic issues','SUPPORT'),('support.queue.finance','Handle fee issues','SUPPORT'),
 ('support.queue.transport','Handle transport issues','SUPPORT'),('support.queue.facilities','Handle facilities issues','SUPPORT'),
 ('support.queue.general','Handle general issues','SUPPORT') ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='SUPPORT_TICKETING' AND (p.permission_code IN ('support.ticket.view','support.create','support.update','support.ticket.manage')
 OR p.permission_code LIKE 'support.queue.%') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE
 (r.role_code IN ('PARENT','TEACHER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','SUPPORT_AGENT','FRONT_DESK','ACCOUNTANT','TRANSPORT_MANAGER')
 AND p.permission_code IN ('support.ticket.view','support.create','support.update'))
 OR (r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL') AND p.permission_code='support.ticket.manage')
 OR (r.role_code IN ('FRONT_DESK','SUPPORT_AGENT') AND p.permission_code='support.queue.general')
 OR (r.role_code='ACCOUNTANT' AND p.permission_code='support.queue.finance')
 OR (r.role_code='TRANSPORT_MANAGER' AND p.permission_code='support.queue.transport')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS support_cases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),number bigint GENERATED ALWAYS AS IDENTITY,
 institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
 requester uuid NOT NULL REFERENCES auth_accounts(id),student uuid REFERENCES students(id) ON DELETE CASCADE,
 department text NOT NULL CHECK(department IN ('Academics','Finance','Transport','Facilities','General')),
 priority text NOT NULL CHECK(priority IN ('Normal','Urgent')),title bytea NOT NULL,
 state text NOT NULL DEFAULT 'Open' CHECK(state IN ('Open','In progress','Resolved','Closed')),
 agent uuid REFERENCES auth_accounts(id),escalated boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 due timestamptz NOT NULL,resolved_at timestamptz,rating smallint CHECK(rating BETWEEN 1 AND 5),
 revision int NOT NULL DEFAULT 0,
 UNIQUE(institution_id,campus_id,id)
);
CREATE INDEX IF NOT EXISTS support_owner ON support_cases(institution_id,campus_id,requester,student,updated_at DESC);
CREATE INDEX IF NOT EXISTS support_queue ON support_cases(institution_id,campus_id,department,state,due);
CREATE TABLE IF NOT EXISTS support_case_events(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,ticket uuid NOT NULL,revision int NOT NULL,
 actor uuid NOT NULL REFERENCES auth_accounts(id),action text NOT NULL,message bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(institution_id,campus_id,ticket,revision),
 FOREIGN KEY(institution_id,campus_id,ticket) REFERENCES support_cases(institution_id,campus_id,id) ON DELETE CASCADE
);
