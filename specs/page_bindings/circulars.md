# Circulars Page Bindings

## Capability
CIRCULARS

---

## Page: Circular Feed

route: /circulars

view_feature: circular.view

navigation:
- group: Home
- label: Circulars

actions:
- open_circular → circular.view → show
- filter_circulars → circular.view → show

roles:
- ADMIN → full
- TEACHER → partial
- PARENT → partial
- STUDENT → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show pending circulars"
- "Which circulars need my response?"

---

## Page: Create Circular

route: /circulars/create

view_feature: circular.create

navigation:
- group: Operations
- label: Manage Circulars

actions:
- save_draft → circular.create → show
- publish_circular → circular.publish → hide

roles:
- ADMIN → full
- TEACHER → partial if class-level circular creation allowed
- others → none

demo:
- visible: true
- interactive: false
- write_blocked: true

guru:
- "Create a circular"
- "Draft trip consent circular"

---

## Page: Circular Detail

route: /circulars/:id

view_feature: circular.view

actions:
- acknowledge → circular.acknowledge → show
- submit_response → circular.response → show
- send_reminder → circular.remind → hide

roles:
- targeted recipients only
- admins with scope → full view
- teachers with scope → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Explain this circular"
- "Submit my response"

---

## Page: Compliance Dashboard

route: /circulars/compliance

view_feature: circular.analytics

navigation:
- group: Operations
- label: Circular Compliance

actions:
- view_pending_users → circular.analytics → show
- send_bulk_reminder → circular.remind → hide
- export_report → circular.analytics → hide

roles:
- ADMIN → full
- TEACHER → partial for owned audience scope
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show circular compliance"
- "Who has not responded yet?"

---

## Page: Response Summary

route: /circulars/:id/responses

view_feature: circular.analytics

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- export_response_summary → circular.analytics → hide
- open_user_status → circular.analytics → show

roles:
- ADMIN → full
- TEACHER → partial if owned audience
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Summarize responses"
- "How many said yes?"
