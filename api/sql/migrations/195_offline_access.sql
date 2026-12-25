ALTER TABLE institutions
  ADD COLUMN offline_access_days smallint NOT NULL DEFAULT 7
  CHECK (offline_access_days BETWEEN 1 AND 7);
