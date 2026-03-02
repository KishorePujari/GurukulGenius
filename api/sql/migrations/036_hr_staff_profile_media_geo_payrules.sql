-- 036_hr_staff_profile_media_geo_payrules.sql
-- Extends HR staff profile with photo + geo fields and adds pay calculation rules.

ALTER TABLE hr_staff_profiles
  ADD COLUMN IF NOT EXISTS profile_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS location_latitude NUMERIC(10,7),
  ADD COLUMN IF NOT EXISTS location_longitude NUMERIC(10,7);

ALTER TABLE hr_staff_validation_rules
  ADD COLUMN IF NOT EXISTS pay_calc_mode TEXT NOT NULL DEFAULT 'MANUAL_COMPONENTS',
  ADD COLUMN IF NOT EXISTS da_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ta_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hra_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pf_deduction_percent NUMERIC(6,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_hr_staff_validation_rules_pay_calc_mode'
  ) THEN
    ALTER TABLE hr_staff_validation_rules
      ADD CONSTRAINT chk_hr_staff_validation_rules_pay_calc_mode
      CHECK (pay_calc_mode IN ('MANUAL_COMPONENTS', 'AUTO_FROM_BASIC'));
  END IF;
END $$;
