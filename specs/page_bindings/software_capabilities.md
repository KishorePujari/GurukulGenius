# Software Capabilities Module — Page Bindings

## Capability
SOFTWARE_CAPABILITIES

---

## Page: Software Capabilities Hub

route: /software-capabilities

current_web_page: `company_config.html`

view_feature: software_capabilities.view

navigation:
- group: Software Capabilities
- label: Software Capabilities

actions:
- open_capability → software_capabilities.view → show
- toggle_capability → software_capabilities.manage → hide
- open_feature_matrix → software_capabilities.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → none by default
- institution roles → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show software capabilities"
- "Which capabilities are globally enabled?"

---

## Page: Capability Registry

route: /software-capabilities/registry
current_web_page: `capability_registry.html`

view_feature: software_capabilities.view

navigation:
- group: Software Capabilities
- label: Capability Registry

actions:
- create_capability → software_capabilities.manage → hide
- edit_capability → software_capabilities.manage → hide
- disable_capability → software_capabilities.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → partial/full as configured
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show registered capabilities"
- "Explain capability registry"

---

## Page: Feature Matrix

route: /software-capabilities/features
current_web_page: `capability_features.html`

view_feature: software_capabilities.manage

navigation:
- group: Software Capabilities
- label: Feature Matrix

actions:
- add_feature → software_capabilities.manage → show
- update_feature_mapping → software_capabilities.manage → show
- export_matrix → software_capabilities.export → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → partial/full as configured
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show features for ATTENDANCE"
- "How are default features generated?"

---

## Page: Tenant Capability Overrides

route: /software-capabilities/tenants

current_web_page: `institution_config.html`

view_feature: software_capabilities.manage

navigation:
- group: Software Capabilities
- label: Tenant Capability Overrides

actions:
- enable_tenant_capability → software_capabilities.manage → show
- disable_tenant_capability → software_capabilities.manage → show
- view_override_history → software_capabilities.view → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → partial/full
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Which tenants have STORE enabled?"
- "Show tenant override history"

---

## Page: Master Catalogs

route: /software-capabilities/masters

view_feature: software_capabilities.view

navigation:
- group: Software Capabilities
- label: Master Catalogs

actions:
- add_master_value → software_capabilities.manage → hide
- edit_master_value → software_capabilities.manage → hide
- deactivate_master_value → software_capabilities.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- others → none

demo:
- visible: true
- interactive: limited
- write_blocked: true

guru:
- "Show boards catalog"
- "Open fee categories"
- "Which master values are global?"

---

## Page: Capability Audit Log

route: /software-capabilities/audit

view_feature: software_capabilities.view

navigation:
- group: Reports
- label: Capability Audit

actions:
- export_audit → software_capabilities.export → hide
- filter_audit → software_capabilities.view → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → partial/full
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show recent capability changes"
- "Who disabled SMS capability?"
