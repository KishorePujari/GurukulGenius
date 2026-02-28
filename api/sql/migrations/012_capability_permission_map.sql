-- 012_capability_permission_map.sql
-- Explicit mapping between product capabilities and RBAC permissions.

CREATE TABLE IF NOT EXISTS capability_permission_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  capability_id UUID NOT NULL REFERENCES product_capabilities(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES rbac_permissions(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (capability_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_capability_permission_map_active
  ON capability_permission_map (capability_id, permission_id, is_active);

-- Bootstrap mapping from module affinity so existing setups get immediate value.
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id, p.id, TRUE, NOW(), NOW()
FROM product_capabilities c
JOIN rbac_permissions p
  ON UPPER(COALESCE(p.module_code, 'GENERAL')) = UPPER(COALESCE(c.module_code, 'GENERAL'))
ON CONFLICT (capability_id, permission_id) DO UPDATE
  SET is_active = TRUE,
      updated_at = NOW();
