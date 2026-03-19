# HR & Payroll Module — Page Bindings

## Capability
HR_PAYROLL

---

## Page: HR Dashboard

route: /hr

view_feature: hr.view

navigation:
- group: HR
- label: HR & Payroll

actions:
- open_staff_list → hr.view → show
- open_payroll → payroll.view → hide
- open_leave_queue → hr.leave.view → hide
- open_compliance → hr.compliance.view → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HR_ADMIN → full
- PRINCIPAL → partial
- STAFF → none

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show HR summary"
- "Which staff documents are expiring?"
- "Show payroll pending items"

---

## Page: Staff Directory

route: /hr/staff

view_feature: hr.view

navigation:
- group: HR
- label: Staff Directory

actions:
- add_staff → hr.create → hide
- edit_staff → hr.update → hide
- terminate_staff → hr.manage → hide
- transfer_staff → hr.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- HR_ADMIN → full
- PRINCIPAL → partial
- STAFF → view self only if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show staff by designation"
- "Who joined recently?"
- "Show staff needing document updates"

---

## Page: Recruitment / Vacancy

route: /hr/recruitment

view_feature: hr.recruitment.view

navigation:
- group: HR
- label: Recruitment

actions:
- create_vacancy → hr.recruitment.manage → hide
- schedule_interview → hr.recruitment.manage → hide
- mark_selected → hr.recruitment.manage → hide

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- CAMPUS_ADMIN → partial
- PRINCIPAL → partial
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show open vacancies"
- "Which interviews are scheduled today?"

---

## Page: Leave Management

route: /hr/leave

view_feature: hr.leave.view

navigation:
- group: HR
- label: Leave

actions:
- apply_leave → hr.leave.apply → hide
- approve_leave → hr.leave.approve → hide
- reject_leave → hr.leave.approve → hide
- view_leave_balance → hr.leave.view → show

roles:
- HR_ADMIN → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- STAFF → partial for self
- TEACHER → partial for self

mobile:
- visible: true
- bottom_candidate: false
- more_group: Work

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show pending leave approvals"
- "What is my leave balance?"
- "Who is on leave today?"

---

## Page: Payroll Dashboard

route: /hr/payroll

view_feature: payroll.view

navigation:
- group: HR
- label: Payroll

actions:
- open_run → payroll.manage → hide
- open_payslips → payroll.view → show
- open_tax_panel → payroll.tax.manage → hide

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- FINANCE → full
- CAMPUS_ADMIN → partial
- PRINCIPAL → none
- STAFF → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show payroll status"
- "Which payroll runs are pending?"

---

## Page: Payroll Run

route: /hr/payroll/run

view_feature: payroll.manage

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- preview_payroll → payroll.manage → show
- run_payroll → payroll.manage → show
- lock_payroll → payroll.manage → show
- publish_payslips → payroll.manage → show
- recompute_payroll → payroll.manage → show

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- FINANCE → full
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true
- message_on_write: "Demo mode: payroll processing is not executed."

guru:
- "Preview payroll"
- "Show payroll exceptions"
- "Why is payroll blocked?"

---

## Page: Payslips

route: /hr/payslips

view_feature: payroll.view

navigation:
- group: HR
- label: Payslips

actions:
- view_payslip → payroll.view → show
- download_payslip → payroll.export → hide
- publish_payslip → payroll.manage → hide

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- FINANCE → full
- STAFF → partial for self only
- TEACHER → partial for self only

mobile:
- visible: true
- bottom_candidate: false
- more_group: Records

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show my payslip"
- "Who has unpublished payslips?"

---

## Page: Tax & Proofs

route: /hr/tax

view_feature: payroll.tax.view

navigation:
- group: HR
- label: Tax & Proofs

actions:
- choose_tax_regime → payroll.tax.manage → hide
- upload_proof → payroll.tax.submit → hide
- approve_proof → payroll.tax.approve → hide
- view_tax_projection → payroll.tax.view → show

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- FINANCE → full
- STAFF → partial for self
- TEACHER → partial for self

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show pending tax proofs"
- "What is my projected tax?"
- "Old or new regime?"

---

## Page: Appraisals

route: /hr/appraisals

view_feature: hr.appraisal.view

navigation:
- group: HR
- label: Appraisals

actions:
- create_cycle → hr.appraisal.manage → hide
- submit_review → hr.appraisal.review → hide
- approve_appraisal → hr.appraisal.manage → hide

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- CAMPUS_ADMIN → partial
- PRINCIPAL → partial
- STAFF → partial for self if enabled

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show appraisal status"
- "Which appraisals are pending?"

---

## Page: HR Settings

route: /hr/settings

view_feature: hr.settings

navigation:
- group: Settings
- label: HR Settings
- type: settings

actions:
- update_leave_policy → hr.settings → hide
- update_payroll_config → payroll.manage → hide
- update_appraisal_templates → hr.appraisal.manage → hide
- update_tax_defaults → payroll.tax.manage → hide

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- CAMPUS_ADMIN → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain HR settings"
- "How does payroll configuration work?"

---

## Page: HR Reports

route: /hr/reports

view_feature: hr.report

navigation:
- group: Reports
- label: HR Reports

actions:
- export_report → hr.export → hide
- view_leave_report → hr.report → show
- view_payroll_report → hr.report → show
- view_tax_report → hr.report → show

roles:
- SUPER_ADMIN → full
- HR_ADMIN → full
- FINANCE → full
- CAMPUS_ADMIN → partial
- PRINCIPAL → partial

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show leave report"
- "Show payroll summary"
- "Which staff records are incomplete?"