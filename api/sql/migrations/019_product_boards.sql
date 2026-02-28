-- 019_product_boards.sql
-- Converts boards catalog to product-level shared master data.

CREATE TABLE IF NOT EXISTS product_boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_code TEXT UNIQUE NOT NULL,
  board_name TEXT UNIQUE NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_boards_active
  ON product_boards (is_active, sort_order, board_name);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'academic_boards'
  ) THEN
    INSERT INTO product_boards
      (board_code, board_name, description, sort_order, is_active, created_by, updated_by, created_at, updated_at)
    SELECT DISTINCT ON (b.board_code)
      b.board_code,
      b.board_name,
      b.description,
      b.sort_order,
      b.is_active,
      b.created_by,
      b.updated_by,
      b.created_at,
      b.updated_at
    FROM academic_boards b
    ORDER BY b.board_code, b.updated_at DESC NULLS LAST, b.created_at DESC NULLS LAST
    ON CONFLICT (board_code) DO UPDATE
      SET board_name = EXCLUDED.board_name,
          description = EXCLUDED.description,
          sort_order = EXCLUDED.sort_order,
          is_active = EXCLUDED.is_active,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW();

    INSERT INTO product_boards
      (board_code, board_name, description, sort_order, is_active, created_by, updated_by, created_at, updated_at)
    SELECT DISTINCT ON (b.board_name)
      UPPER(REGEXP_REPLACE(COALESCE(b.board_code, b.board_name), '[^A-Za-z0-9]+', '_', 'g')),
      b.board_name,
      b.description,
      b.sort_order,
      b.is_active,
      b.created_by,
      b.updated_by,
      b.created_at,
      b.updated_at
    FROM academic_boards b
    WHERE NOT EXISTS (
      SELECT 1
      FROM product_boards pb
      WHERE pb.board_name = b.board_name
    )
    ORDER BY b.board_name, b.updated_at DESC NULLS LAST, b.created_at DESC NULLS LAST
    ON CONFLICT (board_name) DO NOTHING;
  END IF;
END $$;
