# Software Capabilities Screens

## Implementation Status (March 2026)

This section tracks current state against the control-plane target.

1. Software Capability Toggle (Global) → `Done`
- current page: `company_config.html`

2. Capability + Sub-Feature Catalog → `Done`
- `capability_registry.html` for software-level capability catalog CRUD
- `capability_features.html` for capability to permission (sub-feature) mapping

3. Institution Capability Override (Capability + Sub-Feature) → `Partial`
- current page: `institution_config.html`
- capability-level override exists
- sub-feature-level override pending as dedicated flow

4. Software RBAC Matrix → `Done`
- current page: `rbac_matrix.html`
- software-baseline separation implemented
- navigation: `Platform Settings` → `Role Access (Software)`

5. Institution RBAC Override → `Done`
- dedicated page: `rbac_matrix_institution.html`
- navigation: `Settings` → `Access Control` → `Role Access (Institution)`

6. User Special Grant/Revoke → `Done`
- current page: `user_access_overrides.html`

7. Codex Capability Registration Governance → `Done (docs) / Partial (automation)`
- documentation complete
- CI/script enforcement pending

8. Capability/RBAC Audit Trail → `Partial`
- current page: `access_audit.html`
- dedicated capability/RBAC mutation audit views pending

## 1. Capability Dashboard

Purpose:
High-level overview of capability states.

Widgets:
- total capabilities
- globally enabled count
- globally disabled count
- tenant override count
- dependency warnings count

Actions:
- open registry
- open tenant overrides
- open audit
- search capability

Current implementation baseline:
- `company_config.html` provides software-level toggles grouped by module.
- Must continue to remain instant-save and capability-aware.

---

## 2. Capability Registry

Purpose:
Manage all platform capabilities at software level.

Columns:
- capability code
- name
- category
- globally enabled
- core capability flag
- dependency count
- actions

Actions:
- create capability
- edit capability
- enable/disable capability
- open feature matrix
- open dependencies

Must include:
- core capability badge/lock
- dependency warning before disable
- impact summary (institutions affected)

---

## 3. Feature Matrix

Purpose:
View and manage features under a capability.

Shows:
- feature code
- feature name
- type
- default generated flag

Actions:
- add feature
- edit feature
- deactivate feature
- regenerate defaults if allowed

Must show capability-permission mapping count and quick link to RBAC matrix.

---

## 4. Tenant Capability Overrides

Purpose:
View and manage per-institution overrides.

Filters:
- institution
- capability
- enabled/disabled
- category

Columns:
- institution
- capability
- global state
- tenant state
- dependency health
- actions

Actions:
- enable for tenant
- disable for tenant
- bulk enable/disable
- open history

Current implementation baseline:
- `institution_config.html` supports per-capability institution overrides.
- Must hide non-overrideable capabilities as read-only.

---

## 5. Capability Dependencies

Purpose:
Show dependency graph and configuration warnings.

Examples:
- LMS depends on ACADEMICS
- STORE depends on STUDENTS

Actions:
- add dependency
- edit dependency
- remove dependency
- validate affected tenants

---

## 6. Capability Audit Log

Purpose:
Track who changed what and when.

Filters:
- date range
- actor
- capability
- institution
- action type

Actions:
- export audit
- open related item

Must include actor, institution, capability, old state, new state, reason.

---

## 7. Plan Mapping (Future)

Purpose:
Map capabilities to product plans.

Examples:
- BASIC
- PRO
- ENTERPRISE

Actions:
- assign capability to plan
- preview plan matrix
