-- 020_institution_enabled_boards.sql
-- Institution-level enabling of software-level boards.

CREATE TABLE IF NOT EXISTS institution_enabled_boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  board_id UUID NOT NULL REFERENCES product_boards(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (institution_id, board_id)
);

CREATE INDEX IF NOT EXISTS idx_institution_enabled_boards_lookup
  ON institution_enabled_boards (institution_id, is_enabled, board_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'academic_boards'
  ) THEN
    INSERT INTO institution_enabled_boards
      (institution_id, board_id, is_enabled, created_by, updated_by, created_at, updated_at)
    SELECT DISTINCT
      ab.institution_id,
      pb.id,
      TRUE,
      ab.created_by,
      ab.updated_by,
      COALESCE(ab.created_at, NOW()),
      COALESCE(ab.updated_at, NOW())
    FROM academic_boards ab
    JOIN product_boards pb
      ON pb.board_code = ab.board_code
    ON CONFLICT (institution_id, board_id) DO UPDATE
      SET is_enabled = TRUE,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW();
  END IF;
END $$;
