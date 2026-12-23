ALTER TABLE dashboard_choices DROP CONSTRAINT dashboard_choices_pkey;
CREATE UNIQUE INDEX dashboard_profile_school ON dashboard_choices(institution_id,profile_id,role_code) WHERE campus_id IS NULL;
CREATE UNIQUE INDEX dashboard_profile_campus ON dashboard_choices(institution_id,campus_id,profile_id,role_code) WHERE campus_id IS NOT NULL;
