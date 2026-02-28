-- 027_product_countries.sql
-- Product-level countries master (seeded with India).

CREATE TABLE IF NOT EXISTS product_countries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code TEXT UNIQUE NOT NULL,
  country_name TEXT UNIQUE NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_countries_active
  ON product_countries (is_active, sort_order, country_name);

INSERT INTO product_countries
  (country_code, country_name, sort_order, is_active, created_at, updated_at)
VALUES
  ('IN', 'India', 10, TRUE, NOW(), NOW())
ON CONFLICT (country_code) DO UPDATE
  SET country_name = EXCLUDED.country_name,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();
