INSERT INTO rbac_permissions(permission_code,permission_name,module_code)
VALUES ('fees.accounts.manage','Manage payment accounts and approve routing','FEES')
ON CONFLICT(permission_code) DO NOTHING;
INSERT INTO capability_permission_map(capability_id,permission_id,is_active,created_at,updated_at)
SELECT c.id,p.id,true,now(),now() FROM product_capabilities c CROSS JOIN rbac_permissions p
WHERE c.feature_code='FEES_MANAGEMENT' AND p.permission_code='fees.accounts.manage'
ON CONFLICT(capability_id,permission_id) DO NOTHING;
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p WHERE r.role_code='SUPER_ADMIN'
 AND p.permission_code='fees.accounts.manage' ON CONFLICT DO NOTHING;

ALTER TABLE fee_payment_intents ADD COLUMN merchant text NOT NULL DEFAULT 'legacy',
 ADD COLUMN merchant_key text;
CREATE TABLE fee_payment_routes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 institution_id uuid NOT NULL REFERENCES institutions(id), campus_id uuid REFERENCES campuses(id),
 category text NOT NULL DEFAULT '', merchant text NOT NULL, merchant_key text,
 state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Active','Superseded','Rejected')),
 proposed_by uuid NOT NULL REFERENCES auth_accounts(id), proposed_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by uuid REFERENCES auth_accounts(id), reviewed_at timestamptz,
 CHECK (reviewed_by IS DISTINCT FROM proposed_by)
);
CREATE UNIQUE INDEX fee_route_slot ON fee_payment_routes(institution_id,coalesce(campus_id,institution_id),category,state)
 WHERE state IN ('Pending','Active');
