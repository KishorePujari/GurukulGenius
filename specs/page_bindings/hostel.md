# Hostel Module — Page Bindings

## Capability
HOSTEL

---

## Page: Hostel Dashboard

route: /hostel

view_feature: hostel.view

navigation:
- group: Hostel
- label: Hostel

actions:
- view_occupancy → hostel.view → show
- open_rooms → hostel.manage → hide
- open_complaints → hostel.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HOSTEL_WARDEN → full
- PRINCIPAL → partial
- PARENT → partial for own ward if enabled
- STUDENT → partial for self if enabled

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show hostel occupancy"
- "Which rooms are vacant?"
- "Show hostel issues"

---

## Page: Rooms & Beds

route: /hostel/rooms

view_feature: hostel.manage

navigation:
- group: Hostel
- label: Rooms & Beds

actions:
- add_room → hostel.manage → hide
- assign_bed → hostel.manage → hide
- mark_room_maintenance → hostel.manage → hide

roles:
- HOSTEL_WARDEN → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show vacant beds"
- "Which rooms are under maintenance?"

---

## Page: Resident Allocation

route: /hostel/allocations

view_feature: hostel.manage

navigation:
- group: Hostel
- label: Resident Allocation

actions:
- allocate_student → hostel.manage → show
- transfer_room → hostel.manage → show
- vacate_student → hostel.manage → show

roles:
- HOSTEL_WARDEN → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show room allocations"
- "Which students need allocation?"

---

## Page: Hostel Attendance

route: /hostel/attendance

view_feature: hostel.attendance.view

navigation:
- group: Hostel
- label: Hostel Attendance

actions:
- mark_hostel_attendance → hostel.attendance.manage → hide
- view_absent_residents → hostel.attendance.view → show

roles:
- HOSTEL_WARDEN → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PARENT → partial for own ward if enabled

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show hostel absentees"
- "Who is not in hostel tonight?"

---

## Page: Hostel Fees / Charges

route: /hostel/fees

view_feature: hostel.fees.view

navigation:
- group: Hostel
- label: Hostel Fees

actions:
- update_charge_rules → hostel.fees.manage → hide
- view_due_students → hostel.fees.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- FINANCE → full
- HOSTEL_WARDEN → partial
- PARENT → partial for own ward

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show hostel dues"
- "Which students have unpaid hostel fees?"

---

## Page: Hostel Complaints / Issues

route: /hostel/issues

view_feature: hostel.issues.view

navigation:
- group: Hostel
- label: Hostel Issues

actions:
- create_issue → hostel.issues.manage → hide
- assign_issue → hostel.issues.manage → hide
- close_issue → hostel.issues.manage → hide

roles:
- HOSTEL_WARDEN → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- STUDENT → partial for self if enabled
- PARENT → view own ward-related issues if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show hostel complaints"
- "Which issues are unresolved?"

---

## Page: Hostel Settings

route: /hostel/settings

view_feature: hostel.settings

navigation:
- group: Settings
- label: Hostel Settings
- type: settings

actions:
- update_room_rules → hostel.settings → hide
- update_attendance_rules → hostel.settings → hide
- update_visitor_rules → hostel.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HOSTEL_WARDEN → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain hostel settings"
- "How are hostel room rules configured?"

---

## Page: Hostel Reports

route: /hostel/reports

view_feature: hostel.report

navigation:
- group: Reports
- label: Hostel Reports

actions:
- export_report → hostel.export → hide
- view_occupancy_report → hostel.report → show
- view_issue_report → hostel.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HOSTEL_WARDEN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show hostel occupancy report"
- "Which hostel blocks are full?"