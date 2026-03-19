# Notifications Module — Page Bindings

## Capability
NOTIFICATIONS

---

## Page: Notifications Workspace

route: /notifications

view_feature: notifications.view

navigation:
- workspace: Notifications
- label: Notifications

actions:
- open_notification → notifications.view → show
- mark_read → notifications.view → show
- bulk_mark_read → notifications.view → hide
- acknowledge → notifications.view → show

roles:
- all authenticated roles → partial or full according to their own scope

mobile:
- visible: true
- bottom_candidate: true for all roles
- more_group: none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show unread notifications"
- "Show critical alerts"
- "What needs my attention?"

---

## Page: Notification Detail

route: /notifications/:id

view_feature: notifications.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- acknowledge → notifications.view → show
- open_related_item → notifications.view → show
- dismiss → notifications.view → show

roles:
- all authenticated roles → scoped

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Explain this alert"
- "Open related task"

---

## Page: Notification Preferences

route: /notifications/preferences

view_feature: notifications.manage

navigation:
- group: Settings
- label: Notification Preferences
- type: settings

actions:
- update_channel_preferences → notifications.manage → show
- mute_category → notifications.manage → show
- update_priority_rules → notifications.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- TEACHER → partial for own preferences
- PARENT → partial for own preferences
- STUDENT → partial for own preferences

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "How do I change notification settings?"
- "Mute low-priority alerts"

---

## Page: Notification Queue Monitor

route: /notifications/queue

view_feature: notifications.manage

navigation:
- group: Communication
- label: Notification Queue

actions:
- retry_failed_item → notifications.manage → hide
- inspect_dead_letter → notifications.manage → hide
- filter_queue → notifications.manage → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → none
- TEACHER → none
- PARENT → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show failed notifications"
- "How many notifications are pending?"

---

## Page: Notification Reports

route: /notifications/reports

view_feature: notifications.view

navigation:
- group: Reports
- label: Notification Reports

actions:
- export_report → notifications.manage → hide
- view_delivery_stats → notifications.view → show
- view_ack_summary → notifications.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- FINANCE → partial for fee reminder notifications
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show delivery rate"
- "Which alerts failed most today?"