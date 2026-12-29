INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,
  audience_roles,audience_permissions,audience_features)
VALUES ('GENERAL_ANNOUNCEMENT','General announcements','School news and optional reminders',
  'COMMUNICATION_CENTER','{*}','{communication.view,communication.send,notifications.view,notifications.manage}',
  '{NOTIFICATIONS_CENTER}')
ON CONFLICT (notification_code) DO NOTHING;
