ALTER TABLE circulars ADD COLUMN notice_revision uuid;
UPDATE circulars SET notice_revision=gen_random_uuid() WHERE circular_code LIKE 'NTC-%';

CREATE FUNCTION version_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.circular_code LIKE 'NTC-%' AND (TG_OP='INSERT' OR
    (OLD.title,OLD.content_text,OLD.requires_acknowledgement,OLD.campus_id)
      IS DISTINCT FROM (NEW.title,NEW.content_text,NEW.requires_acknowledgement,NEW.campus_id)) THEN
    NEW.notice_revision:=gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER version_notice BEFORE INSERT OR UPDATE ON circulars
  FOR EACH ROW EXECUTE FUNCTION version_notice();

CREATE TABLE notice_receipts (
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid REFERENCES campuses ON DELETE CASCADE,
  notice_id uuid NOT NULL REFERENCES circulars ON DELETE CASCADE,
  revision uuid NOT NULL,
  profile_id uuid NOT NULL REFERENCES auth_profiles ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  PRIMARY KEY(institution_id,notice_id,revision,profile_id)
);
