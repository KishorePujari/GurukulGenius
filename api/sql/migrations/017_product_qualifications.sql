-- 017_product_qualifications.sql
-- Converts qualifications catalog to product-level shared master data.

CREATE TABLE IF NOT EXISTS product_qualifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qualification_level TEXT NOT NULL DEFAULT 'OTHER'
    CHECK (qualification_level IN ('GRADUATE', 'POST_GRADUATE', 'DIPLOMA', 'DOCTORATE', 'OTHER')),
  qualification_name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (qualification_level, qualification_name)
);

CREATE INDEX IF NOT EXISTS idx_product_qualifications_active
  ON product_qualifications (qualification_level, is_active, sort_order, qualification_name);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'institution_qualifications'
  ) THEN
    INSERT INTO product_qualifications
      (qualification_level, qualification_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
    SELECT DISTINCT ON (q.qualification_level, q.qualification_name)
      q.qualification_level,
      q.qualification_name,
      q.sort_order,
      q.is_active,
      q.created_by,
      q.updated_by,
      q.created_at,
      q.updated_at
    FROM institution_qualifications q
    ORDER BY q.qualification_level, q.qualification_name, q.updated_at DESC NULLS LAST, q.created_at DESC NULLS LAST
    ON CONFLICT (qualification_level, qualification_name) DO UPDATE
      SET sort_order = EXCLUDED.sort_order,
          is_active = EXCLUDED.is_active,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW();
  END IF;
END $$;
