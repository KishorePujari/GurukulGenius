BEGIN;

CREATE TABLE IF NOT EXISTS software_capability_plan_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code text NOT NULL,
  capability_id uuid NOT NULL REFERENCES product_capabilities(id) ON DELETE CASCADE,
  default_enabled boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_capability_plan_mapping'
  ) THEN
    ALTER TABLE software_capability_plan_mappings
      ADD CONSTRAINT uq_capability_plan_mapping UNIQUE (plan_code, capability_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_capability_plan_map_plan_code
  ON software_capability_plan_mappings (plan_code);

CREATE INDEX IF NOT EXISTS idx_capability_plan_map_capability_id
  ON software_capability_plan_mappings (capability_id);

COMMIT;
