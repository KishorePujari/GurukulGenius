-- A logical path can be overwritten. Never expose the cross-file content digest.
ALTER TABLE storage_links ADD COLUMN photo_version uuid;
UPDATE storage_links SET photo_version=gen_random_uuid()
WHERE kind IN ('student-photos','staff-photos');

CREATE FUNCTION storage_photo_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind IN ('student-photos','staff-photos') AND
     (TG_OP='INSERT' OR NEW.digest IS DISTINCT FROM OLD.digest OR OLD.detached_at IS NOT NULL) THEN
    NEW.photo_version:=gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER storage_photo_revision BEFORE INSERT OR UPDATE OF digest,detached_at ON storage_links
FOR EACH ROW EXECUTE FUNCTION storage_photo_revision();
