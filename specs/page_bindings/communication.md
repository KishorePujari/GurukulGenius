# Communication Module — Page Bindings

## Capability
COMMUNICATION

---

## Page: Communication Dashboard

route: /communication

view_feature: communication.view

navigation:
- group: Communication
- label: Communication

actions:
- create_broadcast → communication.send → hide
- view_threads → communication.view → show
- view_templates → communication.reminder.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → partial
- PARENT → partial
- STUDENT → partial
- FINANCE → partial
- others → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show unread messages"
- "Send reminder to parents"
- "Show communication summary"

---

## Page: Inbox / Threads

route: /communication/inbox

view_feature: communication.view

navigation:
- group: Communication
- label: Inbox

actions:
- open_thread → communication.view → show
- create_thread → communication.send → hide
- archive_thread → communication.view → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → full
- PARENT → partial
- STUDENT → partial

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my unread messages"
- "Open thread with Class 6 parents"

---

## Page: Compose / New Message

route: /communication/compose

view_feature: communication.send

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- send_message → communication.send → show
- save_draft → communication.send → show
- attach_file → communication.send → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → partial
- PARENT → limited if parent messaging allowed
- STUDENT → limited if enabled

demo:
- visible: true
- interactive: true
- write_blocked: true
- message_on_write: "Demo mode: messages are not sent."

guru:
- "Draft a message to parents"
- "Send reminder to Class 4 parents"

---

## Page: Broadcasts

route: /communication/broadcasts

view_feature: communication.send

navigation:
- group: Communication
- label: Broadcasts

actions:
- create_broadcast → communication.send → show
- schedule_broadcast → communication.send → hide
- view_delivery → communication.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → partial if class broadcasts allowed
- PARENT → none
- STUDENT → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Create a broadcast"
- "Show failed broadcasts"
- "Who received this message?"

---

## Page: Circulars / Announcements

route: /communication/circulars

view_feature: communication.view

navigation:
- group: Communication
- label: Circulars

actions:
- create_circular → communication.send → hide
- acknowledge_circular → communication.view → show
- export_acknowledgements → communication.reminder.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → partial
- PARENT → partial
- STUDENT → partial

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show unread circulars"
- "Which circulars need acknowledgement?"

---

## Page: Reminder Rules

route: /communication/reminders

view_feature: communication.reminder.manage

navigation:
- group: Communication
- label: Reminder Rules

actions:
- create_rule → communication.reminder.manage → show
- update_rule → communication.reminder.manage → show
- trigger_now → communication.reminder.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- TEACHER → none
- PARENT → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show reminder rules"
- "Create a fee reminder rule"

---

## Page: Templates

route: /communication/templates

view_feature: communication.reminder.manage

navigation:
- group: Settings
- label: Communication Templates
- type: settings

actions:
- create_template → communication.reminder.manage → show
- edit_template → communication.reminder.manage → show
- preview_template → communication.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show message templates"
- "Explain circular template setup"

---

## Page: Delivery & Reports

route: /communication/reports

view_feature: communication.view

navigation:
- group: Reports
- label: Communication Reports

actions:
- export_delivery_report → communication.view → hide
- view_ack_report → communication.view → show
- retry_failed_dispatch → communication.reminder.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- FINANCE → partial for fee reminders
- TEACHER → partial if class messages only

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show failed deliveries"
- "Which circulars are not acknowledged?"