-- 078_normalize_communication_homework_capability_mappings.sql
-- Homework communication capability should only gate communication inbox/send permissions.

BEGIN;

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('COMMUNICATION_HOMEWORK', 'communication.view'),
    ('COMMUNICATION_HOMEWORK', 'communication.send')
),
resolved_keep AS (
  SELECT c.id AS capability_id, p.id AS permission_id
  FROM wanted_map wm
  JOIN product_capabilities c
    ON c.feature_code = wm.feature_code
   AND c.is_active = TRUE
  JOIN rbac_permissions p
    ON p.permission_code = wm.permission_code
   AND p.is_active = TRUE
)
UPDATE capability_permission_map m
SET is_active = TRUE,
    updated_at = NOW()
FROM resolved_keep rk
WHERE m.capability_id = rk.capability_id
  AND m.permission_id = rk.permission_id;

WITH wanted_map(feature_code, permission_code) AS (
  VALUES
    ('COMMUNICATION_HOMEWORK', 'communication.view'),
    ('COMMUNICATION_HOMEWORK', 'communication.send')
)
INSERT INTO capability_permission_map
  (capability_id, permission_id, is_active, created_at, updated_at)
SELECT c.id, p.id, TRUE, NOW(), NOW()
FROM wanted_map wm
JOIN product_capabilities c
  ON c.feature_code = wm.feature_code
 AND c.is_active = TRUE
JOIN rbac_permissions p
  ON p.permission_code = wm.permission_code
 AND p.is_active = TRUE
WHERE NOT EXISTS (
  SELECT 1
  FROM capability_permission_map m
  WHERE m.capability_id = c.id
    AND m.permission_id = p.id
);

WITH keep_rows AS (
  SELECT c.id AS capability_id, p.id AS permission_id
  FROM product_capabilities c
  JOIN capability_permission_map m
    ON m.capability_id = c.id
   AND m.is_active = TRUE
  JOIN rbac_permissions p
    ON p.id = m.permission_id
   AND p.is_active = TRUE
  WHERE c.feature_code = 'COMMUNICATION_HOMEWORK'
    AND p.permission_code IN ('communication.view', 'communication.send')
)
DELETE FROM capability_permission_map m
USING product_capabilities c
WHERE m.capability_id = c.id
  AND c.feature_code = 'COMMUNICATION_HOMEWORK'
  AND m.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1
    FROM keep_rows kr
    WHERE kr.capability_id = m.capability_id
      AND kr.permission_id = m.permission_id
  );

COMMIT;
