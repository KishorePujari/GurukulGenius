# Transport Module — Page Bindings

## Capability
TRANSPORT

---

## Page: Transport Dashboard

route: /transport

view_feature: transport.view

navigation:
- group: Transport
- label: Transport

actions:
- view_live_trips → transport.view → show
- manage_routes → transport.manage → hide
- manage_vehicles → transport.manage → hide
- view_reports → transport.report → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PRINCIPAL → partial
- PARENT → limited
- TEACHER → none
- STUDENT → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show delayed buses"
- "Which routes are active now?"
- "Show transport issues today"

data_scope:
- institution: required
- campus: optional

---

## Page: Live Fleet

route: /transport/live

view_feature: transport.view

navigation:
- group: Transport
- label: Live Fleet

actions:
- refresh_live_map → transport.view → show
- view_trip_detail → transport.view → show
- trigger_sos_followup → transport.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PRINCIPAL → partial
- PARENT → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show buses in progress"
- "Which buses are delayed?"

---

## Page: Routes

route: /transport/routes

view_feature: transport.view

navigation:
- group: Transport
- label: Routes

actions:
- add_route → transport.create → hide
- edit_route → transport.update → hide
- delete_route → transport.delete → hide
- optimize_route → transport.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PRINCIPAL → view
- PARENT → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show route details"
- "Which route has most students?"

---

## Page: Vehicles

route: /transport/vehicles

view_feature: transport.view

navigation:
- group: Transport
- label: Vehicles

actions:
- add_vehicle → transport.create → hide
- edit_vehicle → transport.update → hide
- mark_vehicle_inactive → transport.delete → hide
- update_compliance → transport.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PRINCIPAL → view

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show vehicles with expiring documents"
- "Which bus is inactive?"

---

## Page: Drivers & Attendants

route: /transport/staff

view_feature: transport.view

navigation:
- group: Transport
- label: Drivers & Attendants

actions:
- add_driver → transport.create → hide
- edit_driver → transport.update → hide
- assign_driver → transport.manage → hide
- view_dl_expiry → transport.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show DL expiry alerts"
- "Which drivers need action?"

---

## Page: Transport Attendance

route: /transport/attendance

view_feature: transport.view

navigation:
- group: Transport
- label: Transport Attendance

actions:
- mark_boarding → transport.manage → hide
- mark_dropoff → transport.manage → hide
- view_student_trip_status → transport.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PARENT → partial (ward only)
- STUDENT → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show students not boarded"
- "Which transport attendance is incomplete?"

---

## Page: Transport Settings

route: /transport/settings

view_feature: transport.settings

navigation:
- group: Settings
- label: Transport Settings
- type: settings

actions:
- update_transport_rules → transport.settings → hide
- update_alert_policies → transport.settings → hide
- update_tracking_policies → transport.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain transport settings"
- "How do transport alerts work?"

---

## Page: Transport Reports

route: /transport/reports

view_feature: transport.report

navigation:
- group: Reports
- label: Transport Reports

actions:
- export_report → transport.export → hide
- view_incident_report → transport.report → show
- view_route_utilization → transport.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- TRANSPORT_MANAGER → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show transport report"
- "Which route has low utilization?"