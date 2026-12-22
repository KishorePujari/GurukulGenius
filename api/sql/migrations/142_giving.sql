INSERT INTO product_capabilities(feature_code,feature_name,module_code,description,sort_order)
VALUES ('GIVING','Giving and Impact','GENERAL','Donations, scholarships and community projects',47) ON CONFLICT DO NOTHING;
INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled,config_json,created_at,updated_at)
SELECT 'GIVING','PRODUCT',NULL,true,'{}',now(),now()
WHERE NOT EXISTS(SELECT FROM feature_flags WHERE feature_code='GIVING' AND scope_type='PRODUCT');
INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES
 ('giving.view','View giving campaigns','GENERAL'),('giving.manage','Manage giving and impact','GENERAL')
 ON CONFLICT DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='GIVING' AND p.permission_code IN ('giving.view','giving.manage') ON CONFLICT DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (r.role_code IN ('COMPANY_CEO','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','ALUMNI_COORDINATOR')
 OR (r.role_code IN ('ALUMNI_USER','STUDENT') AND p.permission_code='giving.view'))
 AND p.permission_code IN ('giving.view','giving.manage') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS giving_campaigns(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('Alumni fund','Donation','Sponsorship','Scholarship','Community project')),
 title text NOT NULL, purpose text NOT NULL, goal bigint NOT NULL CHECK(goal>0),
 deadline date NOT NULL, closed boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS giving_title ON giving_campaigns(institution_id,campus_id,lower(title),deadline);
CREATE TABLE IF NOT EXISTS giving_donors(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 label text NOT NULL, kind text NOT NULL CHECK(kind IN ('Individual','Organization','Alumnus')),
 account uuid, UNIQUE(institution_id,campus_id,account), UNIQUE(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS giving_label ON giving_donors(institution_id,campus_id,lower(label)) WHERE account IS NULL;
CREATE TABLE IF NOT EXISTS giving_pledges(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,
 campaign uuid NOT NULL,donor uuid NOT NULL,amount bigint NOT NULL CHECK(amount>0),terms text,
 state text NOT NULL DEFAULT 'Pledged' CHECK(state IN ('Pledged','Received','Cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),received_at timestamptz,reference text,method text,
 FOREIGN KEY(institution_id,campus_id,campaign) REFERENCES giving_campaigns(institution_id,campus_id,id) ON DELETE CASCADE,
 FOREIGN KEY(institution_id,campus_id,donor) REFERENCES giving_donors(institution_id,campus_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,reference)
);
CREATE UNIQUE INDEX IF NOT EXISTS giving_open_pledge ON giving_pledges(institution_id,campus_id,campaign,donor) WHERE state='Pledged';
CREATE INDEX IF NOT EXISTS giving_history ON giving_pledges(institution_id,campus_id,campaign,created_at);
CREATE TABLE IF NOT EXISTS giving_awards(
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,campaign uuid NOT NULL,
 concession uuid PRIMARY KEY REFERENCES fee_concessions ON DELETE CASCADE,
 FOREIGN KEY(institution_id,campus_id,campaign) REFERENCES giving_campaigns(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS giving_funds ON giving_awards(institution_id,campus_id,campaign);
CREATE TABLE IF NOT EXISTS giving_updates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,campaign uuid NOT NULL,
 day date NOT NULL,outcome text NOT NULL,beneficiaries integer NOT NULL CHECK(beneficiaries>=0),
 FOREIGN KEY(institution_id,campus_id,campaign) REFERENCES giving_campaigns(institution_id,campus_id,id) ON DELETE CASCADE,
 UNIQUE(institution_id,campus_id,campaign,day,outcome)
);
