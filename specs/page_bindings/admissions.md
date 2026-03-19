# Admissions Module — Page Bindings

## Capability
ADMISSIONS

---

## Page: Admissions Dashboard

route: /admissions

view_feature: admissions.view

navigation:
- group: Students
- label: Admissions

actions:
- create_enquiry → admissions.create → hide
- open_applications → admissions.view → show
- open_followups → admissions.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- FRONT_OFFICE → full
- PRINCIPAL → partial
- CHAIRMAN_FOUNDER → partial
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show admission summary"
- "How many applications are pending?"
- "Show follow-up queue"

---

## Page: Admission Enquiries

route: /admissions/enquiries

view_feature: admissions.view

navigation:
- group: Students
- label: Enquiries

actions:
- add_enquiry → admissions.create → hide
- update_followup → admissions.update → hide
- convert_to_application → admissions.manage → hide

roles:
- FRONT_OFFICE → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial

mobile:
- visible: true
- bottom_candidate: false
- more_group: Work

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show new enquiries"
- "Which enquiries need follow-up?"

---

## Page: Admission Applications

route: /admissions/applications

view_feature: admissions.view

navigation:
- group: Students
- label: Applications

actions:
- create_application → admissions.create → hide
- edit_application → admissions.update → hide
- verify_documents → admissions.manage → hide
- approve_application → admissions.approve → hide
- reject_application → admissions.approve → hide

roles:
- FRONT_OFFICE → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial
- PARENT → partial for own submitted application if public flow enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show pending applications"
- "Which applications are missing documents?"

---

## Page: Document Verification

route: /admissions/documents

view_feature: admissions.manage

navigation:
- group: Students
- label: Admission Documents

actions:
- verify_document → admissions.manage → show
- reject_document → admissions.manage → show
- request_resubmission → admissions.manage → show

roles:
- FRONT_OFFICE → full
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → partial

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show incomplete documents"
- "Which applications need resubmission?"

---

## Page: Admission Review / Selection

route: /admissions/review

view_feature: admissions.approve

navigation:
- group: Students
- label: Admission Review

actions:
- shortlist → admissions.approve → show
- approve → admissions.approve → show
- reject → admissions.approve → show
- waitlist → admissions.approve → show

roles:
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- PRINCIPAL → full
- FRONT_OFFICE → partial view
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show approved applications"
- "Who is waitlisted?"

---

## Page: Admission to Student Conversion

route: /admissions/convert

view_feature: admissions.manage

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- assign_class → admissions.manage → show
- assign_fee_plan → admissions.manage → show
- create_student_record → admissions.manage → show
- create_parent_record → admissions.manage → show

roles:
- CAMPUS_ADMIN → full
- SUPER_ADMIN → full
- FRONT_OFFICE → partial
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true
- message_on_write: "Demo mode: student records are not created."

guru:
- "Convert application to student"
- "What is missing before admission approval?"

---

## Page: Admission Settings

route: /admissions/settings

view_feature: admissions.settings

navigation:
- group: Settings
- label: Admission Settings
- type: settings

actions:
- update_form_fields → admissions.settings → hide
- update_document_rules → admissions.settings → hide
- update_approval_flow → admissions.settings → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain admission settings"
- "How do required documents work?"

---

## Page: Admission Reports

route: /admissions/reports

view_feature: admissions.report

navigation:
- group: Reports
- label: Admission Reports

actions:
- export_report → admissions.export → hide
- view_conversion_report → admissions.report → show
- view_source_report → admissions.report → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- CHAIRMAN_FOUNDER → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show admission conversion rate"
- "Which source gives most admissions?"