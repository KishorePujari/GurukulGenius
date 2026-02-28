-- 026_drop_product_courses.sql
-- Cleanup: courses are institution-level now, so legacy product_courses is removed.

DROP TABLE IF EXISTS product_courses;
