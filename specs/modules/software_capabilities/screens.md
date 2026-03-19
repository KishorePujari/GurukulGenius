# Software Capabilities Screens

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