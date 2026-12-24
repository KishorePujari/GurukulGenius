-- One entry per transaction and affected audience. Never store the source row.
CREATE TABLE mobile_change_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid, section_id uuid, audience_role text, audience_profile uuid,
 scope text NOT NULL CHECK(scope IN ('roster','homework','notices','timetable','marks_entry',
   'planning','transport','hostel','library','school_store')),
 writer bigint NOT NULL DEFAULT txid_current(), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX mobile_change_batch ON mobile_change_events
 (writer,institution_id,scope,coalesce(campus_id::text,''),coalesce(section_id::text,''),
  coalesce(audience_role,''),coalesce(audience_profile::text,''));
CREATE INDEX mobile_change_school ON mobile_change_events(institution_id,id);
CREATE TABLE mobile_change_delivery (
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 device_id uuid NOT NULL REFERENCES notification_device_tokens ON DELETE CASCADE,
 scope text NOT NULL, generation uuid NOT NULL DEFAULT gen_random_uuid(),
 attempts int NOT NULL DEFAULT 0, due timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL DEFAULT now()+interval '1 day',
 PRIMARY KEY(institution_id,device_id,scope)
);
CREATE INDEX mobile_change_due ON mobile_change_delivery(due) WHERE attempts<5;
CREATE INDEX mobile_change_expiry ON mobile_change_delivery(expires);

CREATE FUNCTION capture_mobile_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 item record; school uuid; campus uuid; section uuid; target text; who uuid;
 domain text; notice record;
BEGIN
 IF TG_TABLE_NAME='transport_trips' AND TG_OP='UPDATE' THEN
   IF OLD.ended IS NOT DISTINCT FROM NEW.ended AND OLD.roster IS NOT DISTINCT FROM NEW.roster THEN RETURN NULL; END IF;
 END IF;
 IF TG_TABLE_NAME='academic_schedules' AND TG_OP='UPDATE' THEN
   IF OLD.published IS NOT DISTINCT FROM NEW.published THEN RETURN NULL; END IF;
 END IF;
 FOR i IN 1..2 LOOP
   IF i=1 THEN
     IF TG_OP='INSERT' THEN CONTINUE; END IF;
     item:=OLD;
   ELSE
     IF TG_OP='DELETE' THEN CONTINUE; END IF;
     item:=NEW;
   END IF;
   school:=NULL; campus:=NULL; section:=NULL; target:=NULL; who:=NULL;
   CASE TG_TABLE_NAME
     WHEN 'circular_audience' THEN
       IF NOT item.is_active THEN CONTINUE; END IF;
       SELECT institution_id,campus_id INTO notice FROM circulars
         WHERE id=item.circular_id AND circular_code LIKE 'NTC-%' AND status='PUBLISHED';
       IF NOT FOUND THEN CONTINUE; END IF;
       school:=notice.institution_id; campus:=coalesce(item.campus_id,notice.campus_id);
       target:=item.role_code; who:=item.profile_id;
     WHEN 'circulars' THEN
       IF item.circular_code NOT LIKE 'NTC-%' OR item.status<>'PUBLISHED' THEN CONTINUE; END IF;
       INSERT INTO mobile_change_events(institution_id,campus_id,scope,audience_role,audience_profile)
         SELECT item.institution_id,coalesce(a.campus_id,item.campus_id),'notices',a.role_code,a.profile_id
         FROM circular_audience a WHERE a.circular_id=item.id AND a.is_active
         ON CONFLICT DO NOTHING;
       CONTINUE;
     WHEN 'staff_teaching_assignments','class_section_staff_assignments' THEN
       section:=item.campus_course_section_id;
       SELECT c.institution_id,c.id INTO school,campus FROM campus_course_sections s
         JOIN campuses c ON c.id=s.campus_id WHERE s.id=section;
       -- Removed staff may no longer match the assignment at delivery.
       section:=NULL;
     WHEN 'campus_course_sections' THEN
       campus:=item.campus_id;
       SELECT institution_id INTO school FROM campuses WHERE id=campus;
     WHEN 'staff_leave_requests','institution_subjects','institution_course_subject_map','institution_academic_years' THEN
       school:=item.institution_id;
     WHEN 'student_academic_details','student_leave_requests','attendance_sessions' THEN
       school:=item.institution_id; campus:=item.campus_id; section:=item.campus_course_section_id;
     WHEN 'homework' THEN
       IF item.status<>'PUBLISHED' THEN CONTINUE; END IF;
       school:=item.institution_id; campus:=item.campus_id; section:=item.section_id;
     WHEN 'academic_schedules' THEN
       IF item.published IS NULL THEN CONTINUE; END IF;
       school:=item.institution_id; campus:=item.campus_id;
     ELSE
       school:=item.institution_id; campus:=item.campus_id;
   END CASE;
   IF school IS NULL THEN CONTINUE; END IF;
   FOREACH domain IN ARRAY TG_ARGV LOOP
     INSERT INTO mobile_change_events(institution_id,campus_id,section_id,scope,audience_role,audience_profile)
       VALUES(school,campus,section,domain,target,who) ON CONFLICT DO NOTHING;
   END LOOP;
 END LOOP;
 PERFORM pg_notify('gg_delivery','');
 RETURN NULL;
END $$;

DO $$
DECLARE t record;
BEGIN
 FOR t IN SELECT * FROM (VALUES
 ('circulars','notices'),('circular_audience','notices'),('homework','homework'),
 ('students','roster'),('student_academic_details','roster,homework,timetable'),
 ('student_leave_requests','roster'),('attendance_sessions','roster'),
 ('staff_leave_requests','roster,timetable'),('class_section_staff_assignments','roster,timetable'),
 ('staff_teaching_assignments','roster,timetable'),('campus_course_sections','roster,timetable'),
 ('campus_course_offerings','roster,timetable'),('institution_academic_years','roster,timetable'),
 ('institution_subjects','timetable'),('institution_course_subject_map','timetable'),
 ('academic_schedules','timetable'),('school_calendar_days','timetable,roster'),
 ('exam_cycles','marks_entry'),('planning_units','planning'),('planning_lessons','planning'),
 ('transport_routes','transport'),('transport_riders','transport'),('transport_trips','transport'),
 ('transport_events','transport'),('hostel_stays','hostel'),('hostel_marks','hostel'),('hostel_outings','hostel'),
 ('library_loans','library'),('library_copies','library'),('library_titles','library'),('library_policy','library'),
 ('store_allocations','school_store'),('store_handovers','school_store'),('store_kits','school_store')
 ) AS config(tbl,domains) LOOP
   EXECUTE format('CREATE TRIGGER mobile_change AFTER INSERT OR UPDATE OR DELETE ON %I
     FOR EACH ROW EXECUTE FUNCTION capture_mobile_change(%s)',t.tbl,
     (SELECT string_agg(quote_literal(d),',') FROM unnest(string_to_array(t.domains,',')) d));
 END LOOP;
END $$;
