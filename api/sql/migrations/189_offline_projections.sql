-- Keep the family download scoped to one student's active register entries.
CREATE INDEX attendance_entries_offline_student
  ON attendance_entries (institution_id,student_id,session_id) INCLUDE (status)
  WHERE is_active;
CREATE INDEX transport_routes_offline_driver
  ON transport_routes (institution_id,campus_id,driver) WHERE active;
CREATE INDEX transport_routes_offline_attendant
  ON transport_routes (institution_id,campus_id,attendant) WHERE active;
