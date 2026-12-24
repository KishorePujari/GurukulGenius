-- A receipt must never carry across a change of supporting documents.
CREATE FUNCTION refresh_notice_attachment_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE circulars SET notice_revision=gen_random_uuid(),updated_at=now()
    WHERE circular_code LIKE 'NTC-%' AND id IN (
      CASE WHEN TG_OP <> 'INSERT' THEN OLD.circular_id END,
      CASE WHEN TG_OP <> 'DELETE' THEN NEW.circular_id END);
  RETURN NULL;
END $$;
CREATE TRIGGER notice_attachment_version AFTER INSERT OR UPDATE OR DELETE ON circular_attachments
  FOR EACH ROW EXECUTE FUNCTION refresh_notice_attachment_version();
CREATE INDEX offline_notice_attachments ON circular_attachments(circular_id,created_at,id);
