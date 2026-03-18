# Page Capability Binding

This document defines how each UI page connects to:

- capability system
- feature permissions
- sidebar engine
- page actions
- route guards

This acts as a bridge between:

- page_contract_template.md
- capability_registry_template.md
- sidebar_engine.md

---

# 1. Purpose

A page is not just UI.

Every page must explicitly define:

- which capability it belongs to
- which feature controls access
- which features control actions
- how navigation exposes it
- how demo mode behaves

Without this, UI and permissions drift apart.

---

# 2. Mandatory Binding Sections

Every page must define:

1. Capability Binding
2. Feature Binding
3. Navigation Binding
4. Action Binding
5. Route Guard
6. Demo Behavior
7. Role Behavior

---

# 3. Capability Binding

Each page must belong to exactly one primary capability.

## Example

Page: Take Attendance

- capability_code: ATTENDANCE

---

# 4. Feature Binding (Page Level)

Defines who can access the page.

## Required

- view_feature

## Optional

- manage_feature (if admin page)
- settings_feature (if config page)

## Example

Take Attendance Page:
- view_feature: attendance.mark

Attendance Settings Page:
- view_feature: attendance.settings

Users Page:
- view_feature: users.view

---

# 5. Navigation Binding

Defines how this page appears in sidebar.

## Fields

- appears_in_sidebar: true/false
- sidebar_group
- sidebar_label
- sidebar_type (root / settings / action)
- mobile_visibility
- bottom_nav_candidate

## Example

Take Attendance:
- appears_in_sidebar: true
- sidebar_group: ROOT (Teacher)
- sidebar_label: Take Attendance
- sidebar_type: action

Attendance Settings:
- sidebar_group: Settings
- sidebar_type: settings

---

# 6. Action Binding (Critical)

Each UI action must map to a feature.

## Structure

- action_code
- required_feature
- ui_behavior_if_denied

## Example

Page: Users

- add_user → users.create → hide
- edit_user → users.update → hide
- delete_user → users.delete → hide

Page: Attendance

- mark_attendance → attendance.mark → disable
- edit_attendance → attendance.update → hide

---

# 7. Route Guard Binding

Each page must define:

- route
- required_capability
- required_feature
- fallback_behavior

## Example

Route: /attendance/take
- capability: ATTENDANCE
- feature: attendance.mark
- fallback: redirect_dashboard

Route: /attendance/settings
- feature: attendance.settings

---

# 8. Role Behavior Binding

Each page must explicitly define behavior per role.

## Structure

- role_code
- access_type (full / partial / view / none)
- special_rules

## Example

Take Attendance:

Teacher:
- full access

Admin:
- full access

Parent:
- none

---

# 9. Demo Mode Binding

Each page must define demo behavior.

## Fields

- visible_in_demo
- interactive
- write_allowed
- message_on_write

## Example

Take Attendance:
- visible: true
- interactive: true
- write_allowed: false
- message: "Demo mode: changes are not saved"

Settings Page:
- visible: limited
- interactive: false

---

# 10. Guru Binding

Each page must define:

- supported queries
- actions triggered by Guru

## Example

Take Attendance:
- "Mark all present"
- "Show absentees"

Users Page:
- "Add new user"
- "Show inactive users"

---

# 11. Data Access Binding

Defines what data scope applies.

## Fields

- requires_institution_scope: true
- requires_campus_scope: optional
- cross_tenant_allowed: false

---

# 12. Example: Full Binding (Attendance Page)

Page: Take Attendance

Capability:
- ATTENDANCE

Feature:
- view_feature: attendance.mark

Navigation:
- group: ROOT (Teacher)
- label: Take Attendance
- mobile: bottom candidate

Actions:
- mark → attendance.mark → enable
- edit → attendance.update → hide
- finalize → attendance.manage → hide

Route:
- /attendance/take
- requires: attendance.mark

Roles:
- Teacher → full
- Admin → full
- Parent → none

Demo:
- visible
- interactive
- save blocked

Guru:
- "Mark all present"
- "Show absentees"

---

# 13. Codex Rules

Whenever a page is created, Codex must:

- define capability binding
- define feature binding
- define navigation mapping
- define action mapping
- define route guards
- define role behavior
- define demo behavior
- define Guru prompts

Codex must NOT:

- create page without capability
- create actions without feature mapping
- expose page without route guard
- assume default permissions silently

---

# 14. Non-Negotiable Rules

- every page must have capability binding
- every page must define view_feature
- every action must map to a feature
- every route must be guarded
- demo behavior must be defined
- role behavior must be explicit