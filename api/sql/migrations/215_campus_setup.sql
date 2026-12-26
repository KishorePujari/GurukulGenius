-- Existing campuses retain their access; staged launch is opt-in at creation.
ALTER TABLE campuses ADD COLUMN setup_stage text NOT NULL DEFAULT 'LIVE'
 CHECK(setup_stage IN ('DRAFT','ONBOARDING','LIVE')),
 ADD COLUMN setup_revision integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX campus_setup_scope ON campuses(institution_id,id);
CREATE TABLE campus_setup_tasks(
 institution_id uuid NOT NULL, campus_id uuid NOT NULL, task text NOT NULL,
 owner_id uuid REFERENCES auth_profiles(id) ON DELETE SET NULL,
 due date, remind_at timestamptz, reason varchar(240), deferred_until date,
 PRIMARY KEY(institution_id,campus_id,task),
 FOREIGN KEY(institution_id,campus_id) REFERENCES campuses(institution_id,id) ON DELETE CASCADE
);
CREATE INDEX campus_setup_due ON campus_setup_tasks(remind_at) WHERE remind_at IS NOT NULL;
INSERT INTO notification_catalog(notification_code,notification_name,description,feature_code,audience_roles,audience_permissions)
 VALUES('CAMPUS_SETUP','Campus setup','Assigned setup tasks and due dates','CAMPUS_MANAGEMENT',
 ARRAY['SUPER_ADMIN','CAMPUS_ADMIN'],ARRAY['campus.read','campus.manage']);
