-- 021_drop_academic_boards.sql
-- Cleanup after moving boards to product-level catalog.

DROP INDEX IF EXISTS idx_academic_boards_inst_active;
DROP TABLE IF EXISTS academic_boards;
