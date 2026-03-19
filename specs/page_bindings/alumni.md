# Alumni Module — Page Bindings

## Capability
ALUMNI

---

## Page: Alumni Dashboard

route: /alumni

view_feature: alumni.view

navigation:
- group: Alumni
- label: Alumni

actions:
- open_directory → alumni.view → show
- open_events → alumni.manage → hide
- open_engagement → alumni.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ALUMNI_COORDINATOR → full
- PRINCIPAL → partial
- ALUMNI_USER → partial
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show alumni summary"
- "Which alumni are recently active?"

---

## Page: Alumni Directory

route: /alumni/directory

view_feature: alumni.view

navigation:
- group: Alumni
- label: Alumni Directory

actions:
- add_alumni → alumni.manage → hide
- edit_profile → alumni.manage → hide
- search_alumni → alumni.view → show

roles:
- ALUMNI_COORDINATOR → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ALUMNI_USER → partial
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Find alumni by batch"
- "Show alumni by profession"

---

## Page: Alumni Profile

route: /alumni/:id

view_feature: alumni.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- edit_profile → alumni.manage → hide
- connect_with_alumni → alumni.view → show
- update_engagement_status → alumni.manage → hide

roles:
- ALUMNI_COORDINATOR → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ALUMNI_USER → partial/self
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show alumni profile"
- "What is this alumnus doing now?"

---

## Page: Alumni Events

route: /alumni/events

view_feature: alumni.view

navigation:
- group: Alumni
- label: Events

actions:
- create_event → alumni.manage → hide
- invite_alumni → alumni.manage → hide
- mark_attendance → alumni.manage → hide

roles:
- ALUMNI_COORDINATOR → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ALUMNI_USER → view
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show upcoming alumni events"
- "Which alumni have RSVP'd?"

---

## Page: Alumni Engagement / Donations

route: /alumni/engagement

view_feature: alumni.view

navigation:
- group: Alumni
- label: Engagement

actions:
- record_engagement → alumni.manage → hide
- record_donation → alumni.manage → hide
- export_engagement → alumni.export → hide

roles:
- ALUMNI_COORDINATOR → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- ALUMNI_USER → view self related data if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show engaged alumni"
- "Which alumni contributed recently?"

---

## Page: Alumni Settings

route: /alumni/settings

view_feature: alumni.settings

navigation:
- group: Settings
- label: Alumni Settings
- type: settings

actions:
- update_visibility_rules → alumni.settings → hide
- update_event_rules → alumni.settings → hide
- update_directory_access → alumni.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ALUMNI_COORDINATOR → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain alumni settings"
- "Who can access alumni directory?"

---

## Page: Alumni Reports

route: /alumni/reports

view_feature: alumni.report

navigation:
- group: Reports
- label: Alumni Reports

actions:
- export_report → alumni.export → hide
- view_engagement_report → alumni.report → show
- view_batch_report → alumni.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- ALUMNI_COORDINATOR → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show alumni report"
- "Which batches are most active?"