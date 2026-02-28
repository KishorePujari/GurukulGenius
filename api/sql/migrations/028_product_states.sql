-- 028_product_states.sql
-- Product-level states master linked to countries.

CREATE TABLE IF NOT EXISTS product_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code TEXT NOT NULL REFERENCES product_countries(country_code) ON DELETE CASCADE,
  state_code TEXT NOT NULL,
  state_name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (country_code, state_code),
  UNIQUE (country_code, state_name)
);

CREATE INDEX IF NOT EXISTS idx_product_states_active
  ON product_states (country_code, is_active, sort_order, state_name);

-- Seed full India states + union territories list.
INSERT INTO product_states
  (country_code, state_code, state_name, sort_order, is_active, created_at, updated_at)
VALUES
  ('IN', 'AN', 'Andaman and Nicobar Islands', 10, TRUE, NOW(), NOW()),
  ('IN', 'AP', 'Andhra Pradesh', 20, TRUE, NOW(), NOW()),
  ('IN', 'AR', 'Arunachal Pradesh', 30, TRUE, NOW(), NOW()),
  ('IN', 'AS', 'Assam', 40, TRUE, NOW(), NOW()),
  ('IN', 'BR', 'Bihar', 50, TRUE, NOW(), NOW()),
  ('IN', 'CH', 'Chandigarh', 60, TRUE, NOW(), NOW()),
  ('IN', 'CG', 'Chhattisgarh', 70, TRUE, NOW(), NOW()),
  ('IN', 'DD', 'Dadra and Nagar Haveli and Daman and Diu', 80, TRUE, NOW(), NOW()),
  ('IN', 'DL', 'Delhi', 90, TRUE, NOW(), NOW()),
  ('IN', 'GA', 'Goa', 100, TRUE, NOW(), NOW()),
  ('IN', 'GJ', 'Gujarat', 110, TRUE, NOW(), NOW()),
  ('IN', 'HR', 'Haryana', 120, TRUE, NOW(), NOW()),
  ('IN', 'HP', 'Himachal Pradesh', 130, TRUE, NOW(), NOW()),
  ('IN', 'JK', 'Jammu and Kashmir', 140, TRUE, NOW(), NOW()),
  ('IN', 'JH', 'Jharkhand', 150, TRUE, NOW(), NOW()),
  ('IN', 'KA', 'Karnataka', 160, TRUE, NOW(), NOW()),
  ('IN', 'KL', 'Kerala', 170, TRUE, NOW(), NOW()),
  ('IN', 'LA', 'Ladakh', 180, TRUE, NOW(), NOW()),
  ('IN', 'LD', 'Lakshadweep', 190, TRUE, NOW(), NOW()),
  ('IN', 'MP', 'Madhya Pradesh', 200, TRUE, NOW(), NOW()),
  ('IN', 'MH', 'Maharashtra', 210, TRUE, NOW(), NOW()),
  ('IN', 'MN', 'Manipur', 220, TRUE, NOW(), NOW()),
  ('IN', 'ML', 'Meghalaya', 230, TRUE, NOW(), NOW()),
  ('IN', 'MZ', 'Mizoram', 240, TRUE, NOW(), NOW()),
  ('IN', 'NL', 'Nagaland', 250, TRUE, NOW(), NOW()),
  ('IN', 'OD', 'Odisha', 260, TRUE, NOW(), NOW()),
  ('IN', 'PY', 'Puducherry', 270, TRUE, NOW(), NOW()),
  ('IN', 'PB', 'Punjab', 280, TRUE, NOW(), NOW()),
  ('IN', 'RJ', 'Rajasthan', 290, TRUE, NOW(), NOW()),
  ('IN', 'SK', 'Sikkim', 300, TRUE, NOW(), NOW()),
  ('IN', 'TN', 'Tamil Nadu', 310, TRUE, NOW(), NOW()),
  ('IN', 'TS', 'Telangana', 320, TRUE, NOW(), NOW()),
  ('IN', 'TR', 'Tripura', 330, TRUE, NOW(), NOW()),
  ('IN', 'UP', 'Uttar Pradesh', 340, TRUE, NOW(), NOW()),
  ('IN', 'UK', 'Uttarakhand', 350, TRUE, NOW(), NOW()),
  ('IN', 'WB', 'West Bengal', 360, TRUE, NOW(), NOW())
ON CONFLICT (country_code, state_code) DO UPDATE
  SET state_name = EXCLUDED.state_name,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();
