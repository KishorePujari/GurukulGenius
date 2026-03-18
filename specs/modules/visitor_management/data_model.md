# Visitor Management Data Model

---

# visitor_entries

id  
institution_id  
campus_id  
visitor_name  
phone_number  
visitor_type_code_value_id  
purpose  
person_to_meet_user_id  
student_reference_id  
vehicle_number  
id_type  
id_number  
entry_time  
exit_time  
visitor_status  
created_by  
created_at  
updated_at

---

# pickup_requests

id  
institution_id  
student_id  
parent_user_id  
gate_location  
request_time  
teacher_status  
security_status  
approved_by_teacher_id  
exit_verified_by_security_id  
exit_time  
created_at  
updated_at

---

# pickup_authorized_guardians

id  
institution_id  
student_id  
guardian_name  
relationship  
phone_number  
id_document  
photo_url  
guardian_status  
created_at  
updated_at

---

# gate_locations

id  
institution_id  
gate_name  
qr_code_value  
gate_status  
created_at  
updated_at

---

# pickup_logs

id  
institution_id  
student_id  
pickup_request_id  
event_type  
event_time  
actor_user_id  
notes