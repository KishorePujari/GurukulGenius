# Settings Module — Page Bindings

## Capability
SETTINGS

---

## Page: Settings Hub

route: /settings

view_feature: settings.view

navigation:
- group: Settings
- label: Settings

actions:
- open_module_setting → settings.view → show
- search_setting → settings.view → show
- update_setting → settings.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → partial
- HR_ADMIN → partial
- FINANCE → partial
- others → none

demo:
- visible: true
- interactive: limited
- write_blocked: true

guru:
- "Open settings"
- "Find attendance settings"
- "Show finance settings"

---

## Page: Institution Settings

route: /settings/institution

view_feature: settings.institution.view

navigation:
- group: Settings
- label: Institution Profile
- type: settings

actions:
- update_institution_profile → settings.institution.manage → hide
- update_branding → settings.institution.manage → hide
- update_default_language → settings.institution.manage → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- COMPANY_CEO → partial
- others → none

demo:
- visible: true
- interactive: false
- write_blocked: true

guru:
- "Show institution settings"
- "How do I change school branding?"

---

## Page: Campus Settings

route: /settings/campus

view_feature: settings.campus.view

navigation:
- group: Settings
- label: Campus Settings
- type: settings

actions:
- add_campus → settings.campus.manage → hide
- update_campus → settings.campus.manage → hide
- deactivate_campus → settings.campus.manage → hide

roles:
- SUPER_ADMIN → full
- COMPANY_CEO → full
- CAMPUS_ADMIN → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show campus settings"
- "How do I manage campuses?"

---

## Page: Templates Hub

route: /settings/templates

view_feature: settings.templates.view

navigation:
- group: Settings
- label: Templates
- type: settings

actions:
- edit_report_template → settings.templates.manage → hide
- edit_notification_template → settings.templates.manage → hide
- preview_template → settings.templates.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- COMPANY_CEO → full
- PRINCIPAL → partial
- others → none

demo:
- visible: true
- interactive: limited
- write_blocked: true

guru:
- "Show templates"
- "Explain report templates"

---

## Page: Permissions / Access Settings

route: /settings/access

view_feature: settings.access.view

navigation:
- group: Settings
- label: Access Management
- type: settings

actions:
- update_role_defaults → settings.access.manage → hide
- update_user_override → settings.access.manage → hide
- audit_permission_change → settings.access.view → show

roles:
- COMPANY_CEO → full
- SUPER_ADMIN → full
- COMPANY_ASSOCIATE → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain access settings"
- "Who can manage permissions?"

---

## Page: Module Settings Index

route: /settings/modules

view_feature: settings.view

navigation:
- group: Settings
- label: Module Settings
- type: settings

actions:
- open_module_setting → settings.view → show

roles:
- all admin-like roles with settings access → scoped

demo:
- visible: true
- interactive: limited
- write_blocked: true

guru:
- "Show all module settings"
- "Open transport settings"