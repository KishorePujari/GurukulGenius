-- PostgreSQL publishes only after commit. No message content travels on these channels.
CREATE OR REPLACE FUNCTION gg_inbox_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('gg_inbox', NEW.institution_id::text || ':' || NEW.profile_id::text);
  RETURN NEW;
END $$;

CREATE TRIGGER gg_inbox_change AFTER INSERT OR UPDATE OF last_message_id, unread_count, is_archived, is_muted
ON communication_inbox FOR EACH ROW EXECUTE FUNCTION gg_inbox_changed();

CREATE OR REPLACE FUNCTION gg_delivery_ready() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('gg_delivery', '');
  RETURN NULL;
END $$;

CREATE TRIGGER gg_communication_ready AFTER INSERT ON notification_delivery_queue
FOR EACH STATEMENT EXECUTE FUNCTION gg_delivery_ready();
CREATE TRIGGER gg_notification_ready AFTER INSERT ON notifications
FOR EACH STATEMENT EXECUTE FUNCTION gg_delivery_ready();
