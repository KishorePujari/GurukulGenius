# Visitor Management Module — Page Bindings

## Capability
VISITOR_MANAGEMENT

---

## Page: Visitor Dashboard

route: /visitor

view_feature: visitor_management.view

navigation:
- group: Visitor & Security
- label: Visitor & Security

actions:
- view_active_visitors → visitor_management.view → show
- view_pickup_requests → visitor_management.view → show
- open_checkin → visitor_management.checkin → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- SECURITY → full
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
- "Show active visitors"
- "Show pickup requests"
- "Any gate issues today?"

---

## Page: Visitor Check-in

route: /visitor/checkin

view_feature: visitor_management.checkin

navigation:
- group: Visitor & Security
- label: Visitor Check-in
- type: root_action for Security

actions:
- create_checkin → visitor_management.checkin → show
- capture_photo → visitor_management.checkin → show
- assign_badge → visitor_management.checkin → show

roles:
- SECURITY → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → none

mobile:
- visible: true
- bottom_candidate: true for SECURITY
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true
- message_on_write: "Demo mode: visitor entries are not saved."

guru:
- "How do I check in a visitor?"
- "Show visitor flow"

---

## Page: Active Visitors

route: /visitor/active

view_feature: visitor_management.view

navigation:
- group: Visitor & Security
- label: Active Visitors

actions:
- checkout_visitor → visitor_management.checkout → hide
- open_detail → visitor_management.view → show

roles:
- SECURITY → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show visitors still inside campus"
- "Who has not checked out?"

---

## Page: Pickup Requests

route: /visitor/pickups

view_feature: visitor_management.pickup_request

navigation:
- group: Visitor & Security
- label: Pickup Requests
- type: root_action for Security

actions:
- approve_pickup → visitor_management.pickup_approve → hide
- reject_pickup → visitor_management.pickup_reject → hide
- verify_exit → visitor_management.verify_exit → hide

roles:
- SECURITY → full
- TEACHER → partial
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PARENT → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show pending pickup requests"
- "Which pickups are approved?"
- "Any unauthorized pickup attempts?"

---

## Page: Teacher Pickup Panel

route: /visitor/pickups/teacher

view_feature: visitor_management.pickup_request

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- send_student → visitor_management.pickup_approve → hide
- ask_parent_wait → visitor_management.pickup_request → show
- reject_request → visitor_management.pickup_reject → hide

roles:
- TEACHER → full
- PRINCIPAL → view
- SECURITY → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my pickup requests"
- "Which parent is waiting?"

---

## Page: Authorized Guardians

route: /visitor/guardians

view_feature: visitor_management.guardians_view

navigation:
- group: Visitor & Security
- label: Authorized Guardians

actions:
- add_guardian → visitor_management.guardians_manage → hide
- edit_guardian → visitor_management.guardians_manage → hide
- deactivate_guardian → visitor_management.guardians_manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- PARENT → view own child only if enabled
- SECURITY → view only if needed

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show guardians for this student"
- "How are pickup permissions controlled?"

---

## Page: Visitor History

route: /visitor/history

view_feature: visitor_management.report

navigation:
- group: Reports
- label: Visitor Reports

actions:
- export_history → visitor_management.export → hide
- view_log_detail → visitor_management.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- SECURITY → partial
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show visitor history"
- "Show pickup history for today"

---

## Page: Visitor Settings

route: /visitor/settings

view_feature: visitor_management.settings

navigation:
- group: Settings
- label: Visitor Settings
- type: settings

actions:
- update_pickup_rules → visitor_management.settings → hide
- update_qr_gate_rules → visitor_management.settings → hide
- update_early_arrival_rules → visitor_management.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- SECURITY → none
- PRINCIPAL → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain pickup settings"
- "How do QR pickup rules work?"