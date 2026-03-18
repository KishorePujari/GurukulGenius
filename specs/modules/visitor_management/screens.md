# Visitor Management Screens

---

# visitor_dashboard.html

Purpose:

Campus visitor overview.

Widgets:

today visitors  
current visitors inside campus  
visitor type distribution  
pickup requests today  
pending pickup requests  
exit confirmations pending

---

# visitor_register.html

Purpose:

Register visitor entry.

Fields:

visitor_name  
phone_number  
visitor_type  
purpose  
person_to_meet  
department  
student_reference (optional)  
vehicle_number (optional)  
id_type (optional)  
id_number (optional)

Actions:

check-in visitor  
generate visitor pass

---

# visitor_active_list.html

Purpose:

List visitors currently inside campus.

Columns:

visitor_name  
visitor_type  
purpose  
entry_time  
person_to_meet  
status

Actions:

mark exit

---

# visitor_history.html

Purpose:

Historical visitor log.

Filters:

date  
visitor type  
person visited  
security staff  
visitor phone

---

# pickup_requests.html

Purpose:

Manage pickup requests.

Columns:

student  
class  
parent  
gate  
request_time  
teacher_status  
security_status

Actions:

approve pickup  
reject pickup  
mark student exited

---

# pickup_teacher_panel.html

Purpose:

Teacher pickup notifications.

Cards:

student name  
class  
parent name  
gate location  
request time

Actions:

approve  
reject  
wait

---

# pickup_parent_view.html

Purpose:

Parent pickup status.

Displays:

pickup request status  
teacher approval  
student on the way  
student exited

---

# authorized_guardians.html

Purpose:

Manage pickup authorization.

Fields:

guardian_name  
relationship  
phone_number  
id_document  
photo(optional)

---

# visitor_settings.html

Purpose:

Configure visitor system.

Options:

visitor types  
pickup gates  
early arrival limits  
QR pickup enable/disable  
visitor approval rules