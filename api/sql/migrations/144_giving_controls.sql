CREATE TABLE IF NOT EXISTS giving_controls(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,pledge uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('Refund','Recheck')),reason text NOT NULL,
 maker uuid NOT NULL,checker uuid,checker_profile uuid, CHECK(maker<>checker),
 state text NOT NULL DEFAULT 'Requested' CHECK(state IN ('Requested','Rejected','Queued','Processing','Review','Failed','Processed','Rechecked')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),checked_at timestamptz,
 next_check timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0,
 reference text,day date, CHECK((state='Processed')=(day IS NOT NULL)),
 CHECK(state='Requested' OR checker IS NOT NULL),
 UNIQUE(institution_id,reference),
 FOREIGN KEY(institution_id,campus_id,pledge) REFERENCES giving_pledges(institution_id,campus_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS giving_active_control ON giving_controls(institution_id,campus_id,pledge)
 WHERE state NOT IN ('Rejected','Failed','Rechecked');
CREATE INDEX IF NOT EXISTS giving_control_due ON giving_controls(next_check) WHERE state IN ('Queued','Processing');
CREATE INDEX IF NOT EXISTS giving_control_history ON giving_controls(institution_id,campus_id,pledge,created_at DESC);

CREATE OR REPLACE VIEW giving_register AS
 SELECT p.*,c.state AS control_state,
 CASE WHEN c.state='Processed' THEN 'Refunded' ELSE p.state END AS display_state
 FROM giving_pledges p LEFT JOIN giving_controls c ON c.pledge=p.id AND c.institution_id=p.institution_id
 AND c.campus_id=p.campus_id AND c.state NOT IN ('Rejected','Failed','Rechecked');

CREATE OR REPLACE FUNCTION giving_refund_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.state='Processed' THEN RAISE EXCEPTION 'Final refund'; END IF;
 IF NEW.state='Processed' THEN
   PERFORM book_open(NEW.institution_id,NEW.day);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_refund ON giving_controls;
CREATE TRIGGER guard_refund BEFORE UPDATE ON giving_controls FOR EACH ROW EXECUTE FUNCTION giving_refund_guard();

DO $$ BEGIN
 IF to_regclass('operating_before_giving_refunds') IS NULL THEN
   ALTER VIEW operating_journal RENAME TO operating_before_giving_refunds;
 END IF;
END $$;
CREATE OR REPLACE VIEW operating_journal AS SELECT * FROM operating_before_giving_refunds
 UNION ALL SELECT r.institution_id,r.campus_id,c.day,'REV-GIV-'||r.number,r.campaign,
 CASE r.kind WHEN 'Sponsorship' THEN 'Sponsorship income' ELSE 'Donation income' END,
 CASE r.method WHEN 'Razorpay' THEN 'Gateway clearing' WHEN 'Cash' THEN 'Cash' ELSE 'Bank' END,
 r.amount,-r.amount,0::bigint
 FROM giving_controls c JOIN giving_receipts r USING(institution_id,campus_id,pledge)
 WHERE c.state='Processed';

INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code)
 VALUES ('GIVING_RECEIPT','Giving receipts','Contribution acknowledgements and refunds','GIVING') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION giving_notify() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE link text; heading text; recipient uuid; thread uuid; msg uuid; role_name text;
BEGIN
 heading:=CASE WHEN TG_TABLE_NAME='giving_receipts' THEN 'Contribution receipt ready' ELSE 'Contribution refunded' END;
 link:='giving.html?receipt='||NEW.pledge||'&school='||NEW.institution_id||'&campus='||NEW.campus_id;
 INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
 SELECT NEW.institution_id,NEW.campus_id,p.id,a.id,'GIVING_RECEIPT',heading,
   'Open Giving & Impact to download your updated receipt.',link,
   jsonb_build_object('notificationCode','GIVING_RECEIPT','deep_link',link),'["EMAIL","IN_APP"]'::jsonb,'PENDING','NORMAL'
 FROM giving_pledges g JOIN giving_donors d ON d.institution_id=g.institution_id AND d.campus_id=g.campus_id AND d.id=g.donor
 JOIN auth_accounts a ON a.id=d.account AND a.is_active AND NOT a.is_locked
 JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=g.institution_id AND p.is_active
    AND (p.campus_id IS NULL OR p.campus_id=g.campus_id)
 JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active AND pr.is_primary
 JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code IN ('STUDENT','ALUMNI_USER')
 WHERE g.id=NEW.pledge AND g.institution_id=NEW.institution_id AND g.campus_id=NEW.campus_id
 AND EXISTS(SELECT FROM notification_catalog WHERE notification_code='GIVING_RECEIPT' AND is_active AND default_enabled)
 AND NOT EXISTS(SELECT FROM institution_notification_policies n WHERE institution_id=g.institution_id AND notification_code='GIVING_RECEIPT'
    AND n.role_code IN ('*',r.role_code) AND n.is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
 AND NOT EXISTS(SELECT FROM notification_role_policy_defaults n WHERE notification_code='GIVING_RECEIPT'
    AND n.role_code IN ('*',r.role_code) AND n.is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
 AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=a.id AND profile_id=p.id
    AND notification_code='GIVING_RECEIPT' AND NOT is_enabled)
 ORDER BY p.campus_id NULLS LAST,p.id LIMIT 1 RETURNING profile_id INTO recipient;
 IF recipient IS NULL OR EXISTS(SELECT FROM recipient_preferences WHERE institution_id=NEW.institution_id
    AND profile_id=recipient AND channel_type='IN_APP' AND NOT is_opted_in
    AND (notification_code='GIVING_RECEIPT' OR notification_code IS NULL)) THEN RETURN NEW; END IF;
 SELECT r.role_code INTO role_name FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id
   WHERE pr.profile_id=recipient AND pr.is_active AND pr.is_primary AND r.role_code IN ('STUDENT','ALUMNI_USER') LIMIT 1;
 INSERT INTO communication_threads(institution_id,campus_id,thread_type,target_scope,title,meta_json)
   VALUES(NEW.institution_id,NEW.campus_id,'SYSTEM','PROFILE',heading,jsonb_build_object('givingReceipt',link))
   RETURNING id INTO thread;
 INSERT INTO communication_messages(thread_id,institution_id,message_type,title,body,priority)
   VALUES(thread,NEW.institution_id,'SYSTEM',heading,'Open your receipt in Giving & Impact.','NORMAL') RETURNING id INTO msg;
 INSERT INTO communication_thread_participants(thread_id,profile_id,role_code) VALUES(thread,recipient,role_name);
 INSERT INTO communication_inbox(institution_id,profile_id,thread_id,last_message_id,unread_count,is_unread)
   VALUES(NEW.institution_id,recipient,thread,msg,1,true);
 INSERT INTO notification_delivery_queue(institution_id,profile_id,thread_id,message_id,channel,status,payload_json)
   VALUES(NEW.institution_id,recipient,thread,msg,'IN_APP','PENDING',jsonb_build_object('title',heading,'notificationCode','GIVING_RECEIPT'));
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS giving_deliver ON giving_receipts;
CREATE TRIGGER giving_deliver AFTER INSERT ON giving_receipts FOR EACH ROW EXECUTE FUNCTION giving_notify();
DROP TRIGGER IF EXISTS giving_refunded ON giving_controls;
CREATE TRIGGER giving_refunded AFTER UPDATE ON giving_controls FOR EACH ROW WHEN(NEW.state='Processed') EXECUTE FUNCTION giving_notify();
