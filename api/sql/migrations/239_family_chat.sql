ALTER TABLE family_messages ADD COLUMN client_id uuid, ADD COLUMN reply_to bigint,
  ADD FOREIGN KEY(institution_id,campus_id,room,reply_to)
  REFERENCES family_messages(institution_id,campus_id,room,id);
CREATE UNIQUE INDEX family_message_request ON family_messages(institution_id,campus_id,author,client_id);
CREATE TABLE family_room_settings(
  institution_id uuid NOT NULL REFERENCES institutions,
  campus_id uuid NOT NULL REFERENCES campuses,
  profile_id uuid NOT NULL REFERENCES auth_profiles,
  room text NOT NULL,
  pinned boolean NOT NULL DEFAULT false,
  muted boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY(institution_id,campus_id,profile_id,room)
);
CREATE TABLE family_delivery(
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,room text NOT NULL,id bigint NOT NULL,
  recipient uuid NOT NULL REFERENCES auth_profiles,
  PRIMARY KEY(institution_id,campus_id,room,id,recipient),
  FOREIGN KEY(institution_id,campus_id,room,id) REFERENCES family_messages ON DELETE CASCADE
);
-- The existing inbox stream carries only an invalidation, never message content.
CREATE FUNCTION family_signal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
  IF TG_TABLE_NAME='family_messages' THEN
    FOREACH target IN ARRAY NEW.audience LOOP
      PERFORM pg_notify('gg_inbox',NEW.institution_id::text||':'||target::text);
    END LOOP;
  ELSE
    SELECT author INTO target FROM family_messages WHERE institution_id=NEW.institution_id
      AND campus_id=NEW.campus_id AND room=NEW.room AND id=NEW.id;
    PERFORM pg_notify('gg_inbox',NEW.institution_id::text||':'||target::text);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER family_message_event AFTER INSERT ON family_messages FOR EACH ROW EXECUTE FUNCTION family_signal();
CREATE TRIGGER family_delivery_event AFTER INSERT ON family_delivery FOR EACH ROW EXECUTE FUNCTION family_signal();
CREATE TRIGGER family_read_event AFTER INSERT ON family_reads FOR EACH ROW EXECUTE FUNCTION family_signal();
