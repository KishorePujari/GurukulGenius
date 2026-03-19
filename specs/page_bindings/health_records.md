# Health Records Module — Page Bindings

## Capability
HEALTH_RECORDS

---

## Page: Health Dashboard

route: /health

view_feature: health.view

navigation:
- group: Student Services
- label: Health Records

actions:
- open_student_health → health.view → show
- open_screenings → health.manage → hide
- open_immunization → health.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HEALTH_ADMIN → full
- PRINCIPAL → partial
- PARENT → partial for own ward
- STUDENT → partial for self if enabled

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show health summary"
- "Which students have pending health records?"

---

## Page: Student Health Profile

route: /health/students/:id

view_feature: health.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- update_health_record → health.update → hide
- add_screening → health.manage → hide
- add_medical_note → health.manage → hide

roles:
- HEALTH_ADMIN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- PARENT → partial for own ward
- STUDENT → partial for self if enabled
- TEACHER → limited read only if policy allows

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show this student's health history"
- "What screenings are pending?"

---

## Page: Yearly Screenings

route: /health/screenings

view_feature: health.manage

navigation:
- group: Student Services
- label: Screenings

actions:
- schedule_screening → health.manage → show
- record_screening_result → health.manage → show
- mark_followup → health.manage → show

roles:
- HEALTH_ADMIN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show screening schedule"
- "Which students need follow-up?"

---

## Page: Immunization Records

route: /health/immunization

view_feature: health.view

navigation:
- group: Student Services
- label: Immunization

actions:
- add_immunization → health.manage → hide
- update_immunization → health.manage → hide
- view_pending_vaccinations → health.view → show

roles:
- HEALTH_ADMIN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- PARENT → partial for own ward
- STUDENT → view self if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show pending immunization records"
- "Which students have incomplete records?"

---

## Page: Health Settings

route: /health/settings

view_feature: health.settings

navigation:
- group: Settings
- label: Health Settings
- type: settings

actions:
- update_screening_rules → health.settings → hide
- update_record_visibility → health.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HEALTH_ADMIN → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain health settings"
- "Who can view student health records?"

---

## Page: Health Reports

route: /health/reports

view_feature: health.report

navigation:
- group: Reports
- label: Health Reports

actions:
- export_report → health.export → hide
- view_screening_report → health.report → show
- view_immunization_report → health.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HEALTH_ADMIN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show health report"
- "Which screenings are overdue?"