-- 064_capability_dependencies_and_core.sql
-- Adds core capability protection + dependency graph support.

BEGIN;

ALTER TABLE product_capabilities
  ADD COLUMN IF NOT EXISTS is_core_capability BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS capability_dependencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_capability_id UUID NOT NULL REFERENCES product_capabilities(id) ON DELETE CASCADE,
  depends_on_capability_id UUID NOT NULL REFERENCES product_capabilities(id) ON DELETE CASCADE,
  dependency_type TEXT NOT NULL CHECK (UPPER(dependency_type) IN ('HARD', 'SOFT')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_capability_id, depends_on_capability_id)
);

CREATE INDEX IF NOT EXISTS idx_capability_dependencies_source
  ON capability_dependencies (source_capability_id, is_active, dependency_type);

CREATE INDEX IF NOT EXISTS idx_capability_dependencies_depends_on
  ON capability_dependencies (depends_on_capability_id, is_active, dependency_type);

-- Mark essential guardrails as core by default.
UPDATE product_capabilities
SET is_core_capability = TRUE,
    updated_at = NOW()
WHERE feature_code IN ('ROLE_ACCESS_CONTROL', 'USER_ACCESS_OVERRIDES')
  AND is_active = TRUE;

-- Seed foundational hard dependencies if both capabilities exist.
INSERT INTO capability_dependencies
  (source_capability_id, depends_on_capability_id, dependency_type, is_active, created_at, updated_at)
SELECT src.id, dep.id, 'HARD', TRUE, NOW(), NOW()
FROM product_capabilities src
JOIN product_capabilities dep ON dep.feature_code = 'NOTIFICATIONS_CENTER' AND dep.is_active = TRUE
WHERE src.feature_code = 'COMMUNICATION_CENTER'
  AND src.is_active = TRUE
ON CONFLICT (source_capability_id, depends_on_capability_id) DO UPDATE
  SET dependency_type = EXCLUDED.dependency_type,
      is_active = TRUE,
      updated_at = NOW();

INSERT INTO capability_dependencies
  (source_capability_id, depends_on_capability_id, dependency_type, is_active, created_at, updated_at)
SELECT src.id, dep.id, 'HARD', TRUE, NOW(), NOW()
FROM product_capabilities src
JOIN product_capabilities dep ON dep.feature_code = 'ACADEMICS_MANAGEMENT' AND dep.is_active = TRUE
WHERE src.feature_code = 'STUDENT_MANAGEMENT'
  AND src.is_active = TRUE
ON CONFLICT (source_capability_id, depends_on_capability_id) DO UPDATE
  SET dependency_type = EXCLUDED.dependency_type,
      is_active = TRUE,
      updated_at = NOW();

COMMIT;

