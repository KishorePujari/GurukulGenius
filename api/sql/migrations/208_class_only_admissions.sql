-- Exactly one target: a real section or a campus/year offering with no section.
CREATE UNIQUE INDEX admission_offering_scope ON campus_course_offerings(institution_id,campus_id,id);
ALTER TABLE admission_portals
  ALTER COLUMN section_id DROP NOT NULL,
  ADD COLUMN offering_id uuid,
  ADD FOREIGN KEY(institution_id,campus_id,offering_id)
    REFERENCES campus_course_offerings(institution_id,campus_id,id) ON DELETE CASCADE,
  ADD CHECK(num_nonnulls(section_id,offering_id)=1),
  ADD UNIQUE(institution_id,campus_id,offering_id);
ALTER TABLE admission_requests
  ALTER COLUMN section_id DROP NOT NULL,
  ADD COLUMN offering_id uuid,
  ADD FOREIGN KEY(institution_id,campus_id,offering_id)
    REFERENCES campus_course_offerings(institution_id,campus_id,id),
  ADD CHECK(num_nonnulls(section_id,offering_id)=1);
CREATE UNIQUE INDEX admission_class_duplicate ON admission_requests
  (institution_id,campus_id,offering_id,lower(applicant),phone_key)
  WHERE offering_id IS NOT NULL AND status<>'Cancelled';
CREATE INDEX admission_target_queue ON admission_requests
  (institution_id,campus_id,(coalesce(section_id,offering_id)),status,waiting_since,id);
CREATE TABLE admission_class_limits (
  institution_id uuid NOT NULL,campus_id uuid NOT NULL,offering_id uuid NOT NULL,
  seats integer NOT NULL CHECK(seats BETWEEN 1 AND 10000),
  PRIMARY KEY(institution_id,campus_id,offering_id),
  FOREIGN KEY(institution_id,campus_id,offering_id)
    REFERENCES campus_course_offerings(institution_id,campus_id,id) ON DELETE CASCADE
);
