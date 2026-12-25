-- Existing institutions retain their configured access. The two school
-- creation paths opt into core defaults, independently of any subscription.
ALTER TABLE institutions ADD COLUMN core_defaults boolean NOT NULL DEFAULT false;
ALTER TABLE product_capabilities ADD COLUMN school_default boolean NOT NULL DEFAULT false;
UPDATE product_capabilities c SET school_default=true
FROM software_capability_plan_mappings m
WHERE c.id=m.capability_id AND m.plan_code='PILOT_MVP_V1' AND m.is_active AND m.default_enabled;

CREATE OR REPLACE FUNCTION school_plan_allows(school uuid, feature text) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT NOT EXISTS (
    SELECT FROM institutions i WHERE i.id=school AND i.core_defaults
    AND NOT EXISTS (
      SELECT FROM product_capabilities c WHERE c.is_active AND c.feature_code=feature
        AND (c.school_default OR (c.allow_institution_override AND EXISTS (
          SELECT FROM feature_flags f WHERE f.scope_type='INSTITUTION'
            AND f.scope_ref_id=school AND f.feature_code=feature AND f.is_enabled)))
    )
  ) AND NOT EXISTS (
    -- Preserve any prior explicit restrictions during upgrades.
    SELECT FROM institution_licenses l WHERE l.institution_id=school AND l.feature_plan IS NOT NULL
    AND NOT EXISTS (SELECT FROM software_capability_plan_mappings m JOIN product_capabilities c ON c.id=m.capability_id
      WHERE m.plan_code=l.feature_plan AND m.is_active AND m.default_enabled AND c.is_active AND c.feature_code=feature)
  )
$$;
