-- 013_feature_flags_dedupe_and_uniqueness.sql
-- Fixes duplicate feature flag rows (especially PRODUCT scope with NULL scope_ref_id)
-- and enforces scope-safe uniqueness going forward.

-- 1) Keep only latest row per logical key.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY feature_code, scope_type, scope_ref_id
      ORDER BY updated_at DESC, created_at DESC, id DESC
    ) AS rn
  FROM feature_flags
)
DELETE FROM feature_flags f
USING ranked r
WHERE f.id = r.id
  AND r.rn > 1;

-- 2) Normalize PRODUCT scope to always keep scope_ref_id NULL.
UPDATE feature_flags
SET scope_ref_id = NULL,
    updated_at = NOW()
WHERE scope_type = 'PRODUCT'
  AND scope_ref_id IS NOT NULL;

-- 3) Remove broad unique constraint if present; we replace with scoped unique indexes.
ALTER TABLE feature_flags
  DROP CONSTRAINT IF EXISTS feature_flags_feature_code_scope_type_scope_ref_id_key;

-- 4) Enforce unique keys by scope.
CREATE UNIQUE INDEX IF NOT EXISTS uq_feature_flags_product
  ON feature_flags (feature_code)
  WHERE scope_type = 'PRODUCT' AND scope_ref_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_feature_flags_institution
  ON feature_flags (feature_code, scope_ref_id)
  WHERE scope_type = 'INSTITUTION';

CREATE UNIQUE INDEX IF NOT EXISTS uq_feature_flags_campus
  ON feature_flags (feature_code, scope_ref_id)
  WHERE scope_type = 'CAMPUS';

-- 5) Optional performance index for effective lookups.
CREATE INDEX IF NOT EXISTS idx_feature_flags_scope_lookup
  ON feature_flags (feature_code, scope_type, scope_ref_id, updated_at DESC);
