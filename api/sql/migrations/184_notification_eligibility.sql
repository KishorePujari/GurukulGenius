ALTER TABLE notification_catalog
 ADD COLUMN audience_roles text[] NOT NULL DEFAULT '{}',
 ADD COLUMN audience_permissions text[] NOT NULL DEFAULT '{}',
 ADD COLUMN audience_features text[] NOT NULL DEFAULT '{}',
 ADD COLUMN employee_required boolean NOT NULL DEFAULT false;

-- The catalog controls preferences; the originating workflow still determines actual recipients.
WITH rules(code,roles,permissions,features,duty) AS (VALUES
 ('FEE_REMINDER','PARENT','fees.view','FEES_MANAGEMENT',false),
 ('EXAM_ALERT','PARENT STUDENT TEACHER','exams.view exams.manage exams.marks.entry','EXAMS_MANAGEMENT',true),
 ('TRANSPORT_ALERT','PARENT STUDENT DRIVER ATTENDANT','transport.view transport.operate','TRANSPORT_MANAGEMENT',true),
 ('HOMEWORK_POSTED','PARENT STUDENT','homework.view homework.manage','HOMEWORK',false),
 ('CIRCULAR_POSTED','*','circular.view circular.manage','CIRCULARS',false),
 ('DIRECT_MESSAGE','*','communication.view communication.send notifications.view notifications.manage','COMMUNICATION_CENTER',true),
 ('ATTENDANCE_REMINDER','TEACHER','attendance.manage','ATTENDANCE_MANAGEMENT ATTENDANCE_TAKE',true),
 ('ATTENDANCE_OVERDUE','TEACHER PRINCIPAL VICE_PRINCIPAL SUPER_ADMIN CAMPUS_ADMIN CHAIRMAN_FOUNDER','attendance.view attendance.manage','ATTENDANCE_MANAGEMENT',true),
 ('PARENT_PICKUP_REMINDER','PARENT','','',false),
 ('SOS_ALERT','*','','',true),
 ('STUDENT_ABSENT_ALERT','PARENT','attendance.view attendance.manage','ATTENDANCE_MANAGEMENT',false),
 ('LIBRARY_REMINDER','*','library.view','',true),
 ('USER_INVITATIONS','*','invitations.view invitations.manage','',true),
 ('TIMETABLE_PUBLISHED','TEACHER PARENT STUDENT','timetable.view','',true),
 ('STORE_UPDATE','PARENT','store.view','',false),
 ('FACILITIES_UPDATE','*','facilities.view facilities.manage','',true),
 ('GATE_UPDATE','SECURITY TEACHER PRINCIPAL SUPER_ADMIN CAMPUS_ADMIN PARENT FRONT_DESK','visitor.view visitor.manage','',true),
 ('CAMPUS_EMERGENCY','SECURITY PRINCIPAL CAMPUS_ADMIN SUPER_ADMIN','','',true),
 ('HEALTH_UPDATE','PARENT','health.view','',false),
 ('PTM_REMINDER','PARENT TEACHER','lms.ptm.book lms.ptm.manage','',true),
 ('ADMISSIONS_CRM','*','admissions.manage','STUDENT_MANAGEMENT',true),
 ('GIVING_RECEIPT','*','giving.view','',false),
 ('TIMETABLE_COVER','TEACHER','timetable.view','',true),
 ('LEARNING_SUPPORT','PARENT','planning.view','',false),
 ('SUPPORT_FOLLOWUP','*','planning.view','',true),
 ('SUPPORT_ESCALATION','*','planning.manage','',true),
 ('HOME_FOLLOWUP','TEACHER','planning.teach','',true),
 ('EXECUTIVE_REPORT','*','dashboard.executive.view','',false),
 ('GOVERNANCE_DUE','*','governance.view governance.manage','',true)
)
UPDATE notification_catalog c SET audience_roles=string_to_array(r.roles,' '),
 audience_permissions=string_to_array(r.permissions,' '),audience_features=string_to_array(r.features,' '),
 employee_required=r.duty,updated_at=now() FROM rules r WHERE c.notification_code=r.code;

CREATE FUNCTION notification_required(code text, role_name text, school uuid) RETURNS boolean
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
     AND ((n.employee_required AND role_name NOT IN ('PARENT','STUDENT','USER','VENDOR','ALUMNI_USER'))
       OR d.policy_mode='MANDATORY_ON' OR i.policy_mode='MANDATORY_ON'
       OR (n.default_enabled AND NOT n.default_user_editable AND coalesce(i.policy_mode,d.policy_mode,'')<>'USER_CONTROLLED')))
$$;
