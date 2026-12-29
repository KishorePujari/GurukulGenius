ALTER TABLE notification_catalog ADD COLUMN required_roles text[] NOT NULL DEFAULT '{}';
UPDATE notification_catalog SET required_roles=ARRAY['PARENT'],updated_at=now()
 WHERE notification_code IN ('DIRECT_MESSAGE','HOMEWORK_POSTED','SOS_ALERT','STUDENT_ABSENT_ALERT','FEE_REMINDER');

-- A family read only clears the corresponding recipient's alert, never the whole room.
ALTER TABLE communication_threads ADD COLUMN family_message_id bigint;
CREATE INDEX communication_family_alert ON communication_threads(institution_id,campus_id,family_message_id)
 WHERE family_message_id IS NOT NULL;

CREATE OR REPLACE FUNCTION notification_required(code text, role_name text, school uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM notification_catalog n
   LEFT JOIN LATERAL (SELECT policy_mode FROM notification_role_policy_defaults
     WHERE notification_code=code AND role_code IN ('*',role_name) AND is_active
     ORDER BY (role_code=role_name) DESC LIMIT 1) d ON true
   LEFT JOIN LATERAL (SELECT policy_mode FROM institution_notification_policies
     WHERE institution_id=school AND notification_code=code AND role_code IN ('*',role_name) AND is_active
     ORDER BY (role_code=role_name) DESC LIMIT 1) i ON true
   WHERE n.notification_code=code AND n.is_active
     AND coalesce(d.policy_mode,'')<>'MANDATORY_OFF' AND coalesce(i.policy_mode,'')<>'MANDATORY_OFF'
     AND (role_name=ANY(n.required_roles) OR (n.employee_required AND role_name NOT IN ('PARENT','STUDENT','USER','VENDOR','ALUMNI_USER'))
       OR d.policy_mode='MANDATORY_ON' OR i.policy_mode='MANDATORY_ON'
       OR (n.default_enabled AND NOT n.default_user_editable AND coalesce(i.policy_mode,d.policy_mode,'')<>'USER_CONTROLLED')))
$$;
