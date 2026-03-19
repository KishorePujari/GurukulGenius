# Institution Onboarding Module — Page Bindings

## Capability
INSTITUTION_ONBOARDING

---

## Page: Onboarding Dashboard

route: /onboarding

view_feature: onboarding.view

navigation:
- group: Institutions
- label: Institution Onboarding

actions:
- create_new_institution → onboarding.create → hide
- open_history → onboarding.view → show
- retry_failed_job → onboarding.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- institution roles → none by default

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Start new institution onboarding"
- "Show failed onboarding jobs"

---

## Page: Template Selector

route: /onboarding/templates

view_feature: onboarding.create

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- choose_template → onboarding.create → show
- preview_template → onboarding.view → show
- compare_template → onboarding.view → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Which template suits a CBSE school?"
- "Show onboarding templates"

---

## Page: Onboarding Wizard

route: /onboarding/new

view_feature: onboarding.create

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- save_draft → onboarding.create → show
- preview_setup → onboarding.view → show
- create_institution → onboarding.create → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Help me create a new institution"
- "What details are required for onboarding?"

---

## Page: Onboarding Progress

route: /onboarding/progress/:id

view_feature: onboarding.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- refresh_status → onboarding.view → show
- retry_failed_step → onboarding.manage → hide
- rollback_job → onboarding.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: false
- interactive: false
- write_blocked: true

guru:
- "Show onboarding status"
- "Which step failed?"

---

## Page: Onboarding Result / Readiness

route: /onboarding/result/:id

view_feature: onboarding.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- open_institution → onboarding.view → show
- download_summary → onboarding.export → hide
- clone_setup → onboarding.create → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: false
- interactive: false
- write_blocked: true

guru:
- "Show onboarding readiness"
- "What is pending before go-live?"

---

## Page: Onboarding History

route: /onboarding/history

view_feature: onboarding.view

navigation:
- group: Institutions
- label: Onboarding History

actions:
- open_job → onboarding.view → show
- retry_job → onboarding.manage → hide
- clone_job → onboarding.create → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show recent onboarding jobs"
- "Which onboardings failed this month?"

---

## Page: Template Manager

route: /onboarding/template-manager

view_feature: onboarding.manage

navigation:
- group: Institutions
- label: Onboarding Templates

actions:
- create_template → onboarding.manage → show
- edit_template → onboarding.manage → show
- deactivate_template → onboarding.manage → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full/partial as configured
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Create onboarding template"
- "Show training institute template"

---

## Page: Onboarding Reports

route: /onboarding/reports

view_feature: onboarding.report

navigation:
- group: Reports
- label: Onboarding Reports

actions:
- export_report → onboarding.export → hide
- view_success_rate → onboarding.report → show
- view_template_usage → onboarding.report → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show onboarding report"
- "Which template is used most?"