ALTER TABLE storage_tickets ADD COLUMN source_hash text,
  ADD COLUMN staging_provider text CHECK(staging_provider IN ('LOCAL_FS','S3','R2')),
  ADD COLUMN received integer NOT NULL DEFAULT 0 CHECK(received BETWEEN 0 AND bytes),
  ADD COLUMN attachment_id uuid;
CREATE INDEX storage_resume_scope ON storage_tickets
  (institution_id,profile_id,kind,record_id,source_hash) WHERE source_hash IS NOT NULL;
