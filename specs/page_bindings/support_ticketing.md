# Support Ticketing Module — Page Bindings

## Capability
SUPPORT_TICKETING

---

## Page: Support Dashboard

route: /support

view_feature: support.view

navigation:
- group: Support
- label: Support Tickets

actions:
- create_ticket → support.create → hide
- view_queue → support.view → show
- open_reports → support.report → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- SUPPORT_AGENT → full
- TEACHER → partial
- STAFF → partial
- PARENT → partial if enabled
- STUDENT → partial if enabled

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show open tickets"
- "Which tickets are overdue?"

---

## Page: Ticket List / Queue

route: /support/tickets

view_feature: support.view

navigation:
- group: Support
- label: Ticket Queue

actions:
- create_ticket → support.create → hide
- assign_ticket → support.manage → hide
- update_status → support.manage → hide
- close_ticket → support.manage → hide

roles:
- SUPPORT_AGENT → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- TEACHER → partial for own tickets
- STAFF → partial for own tickets
- PARENT → partial for own tickets if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show my tickets"
- "Which tickets are unresolved?"

---

## Page: Ticket Detail

route: /support/tickets/:id

view_feature: support.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- add_comment → support.update → hide
- assign_agent → support.manage → hide
- change_priority → support.manage → hide
- close_ticket → support.manage → hide

roles:
- SUPPORT_AGENT → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- requester_roles → partial on own ticket
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Explain this ticket"
- "What is pending on this ticket?"

---

## Page: Create Ticket

route: /support/new

view_feature: support.create

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- submit_ticket → support.create → show
- attach_file → support.create → show

roles:
- SUPPORT_AGENT → full
- TEACHER → full
- STAFF → full
- PARENT → partial if enabled
- STUDENT → partial if enabled
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full

demo:
- visible: true
- interactive: true
- write_blocked: true
- message_on_write: "Demo mode: tickets are not created."

guru:
- "Create a support ticket"
- "How do I report an issue?"

---

## Page: Support Settings

route: /support/settings

view_feature: support.settings

navigation:
- group: Settings
- label: Support Settings
- type: settings

actions:
- update_categories → support.settings → hide
- update_sla_rules → support.settings → hide
- update_assignment_rules → support.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- SUPPORT_AGENT → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain ticket settings"
- "How do SLA rules work?"

---

## Page: Support Reports

route: /support/reports

view_feature: support.report

navigation:
- group: Reports
- label: Support Reports

actions:
- export_report → support.export → hide
- view_sla_report → support.report → show
- view_resolution_report → support.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- SUPPORT_AGENT → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show support report"
- "Which tickets breached SLA?"