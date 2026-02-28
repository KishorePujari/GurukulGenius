-- 018_drop_institution_qualifications.sql
-- Cleanup after moving qualifications to product-level shared catalog.

DROP INDEX IF EXISTS idx_institution_qualifications_active;
DROP TABLE IF EXISTS institution_qualifications;
