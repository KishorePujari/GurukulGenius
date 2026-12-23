INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,default_enabled,default_user_editable)
VALUES ('TIMETABLE_COVER','Teacher substitution changes','Published teaching cover assignments and cancellations','TIMETABLE',true,true)
ON CONFLICT (notification_code) DO NOTHING;
