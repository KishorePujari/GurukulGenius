# Capability Registry Template

This document defines the standard template for registering any new software capability, feature set, navigation mapping, and UI/action control in Gurukul Genius.

It is the companion to:

- specs/platform/capability_system.md
- specs/platform/sidebar_engine.md
- specs/navigation/*
- specs/implementation/page_contract_template.md

The purpose of this template is to ensure that whenever a new module or feature is introduced, Codex automatically and consistently adds:

- capability definition
- default feature definitions
- sidebar/menu entries
- settings entries
- quick actions
- mobile navigation mapping
- route guards
- page action visibility rules

This file is the standard registration recipe.

---

# 1. Core Rule

Whenever a new module/capability is introduced, it must not be added only as:

- a page
- an API
- a menu item
- a database table

It must be added as a **full capability registration package**.

This means every capability should be defined through one consistent structure.

---

# 2. Registration Package Structure

Each capability registration should include these sections:

1. Capability Identity
2. Capability Scope
3. Default Feature Set
4. Role Defaults
5. Navigation Mapping
6. Mobile Navigation Mapping
7. Quick Actions Mapping
8. Route Guard Mapping
9. Page Action Mapping
10. Settings Mapping
11. Reporting / Export Mapping
12. Audit Requirements
13. Demo Mode Rules
14. Help / Guru Mapping

---

# 3. Capability Identity Section

Every capability must define:

- capability_code
- capability_name
- description
- module_code
- category
- owner_scope
- default_status
- feature_generation_mode

## Example Fields

- capability_code: ATTENDANCE
- capability_name: Attendance
- description: Student and staff attendance workflows
- module_code: attendance
- category: Academic Operations
- owner_scope: SOFTWARE
- default_status: ENABLED
- feature_generation_mode: STANDARD

---

# 4. Capability Scope Section

Each capability must define where it is controlled.

## Software Level
Can this capability be globally enabled/disabled?

## Tenant Level
Can institutions enable/disable it individually?

## Campus Level (Optional)
Can this capability vary by campus?

## Role Level
Which roles can access default features?

## User Override
Can specific users be overridden for this capability?

---

# 5. Default Feature Generation Rules

For every capability, Codex must generate default features.

## Standard Default Features

Required baseline:
- `<capability>.view`
- `<capability>.create`
- `<capability>.update`
- `<capability>.delete`
- `<capability>.manage`

Optional common features:
- `<capability>.settings`
- `<capability>.approve`
- `<capability>.export`
- `<capability>.report`
- `<capability>.assign`
- `<capability>.review`

## Rules
- not every feature must be exposed to every role
- but the registry should define them where meaningful
- if a capability is read-only by nature, create only sensible features

---

# 6. Role Default Mapping Section

The registry must define which roles get which default features.

Suggested structure:
- role_code
- allowed_features
- denied_features optional
- notes

Example:
- SUPER_ADMIN -> attendance.manage, attendance.settings, attendance.report
- TEACHER -> attendance.view, attendance.mark, attendance.edit
- PARENT -> attendance.view
- STUDENT -> attendance.view

This should be a default seed rule, not a hardcoded forever rule.

---

# 7. Navigation Mapping Section

Each capability must define where it appears in navigation.

Suggested fields:
- desktop_group
- desktop_label
- desktop_parent optional
- root_action_entries
- settings_entries
- reports_entries
- hidden_if_no_view
- hidden_if_capability_disabled

## Rules

### Root Action Entry
Use when the role performs this task frequently.
Examples:
- Take Attendance
- Fee Collection
- Visitor Check-in
- Issue / Return

### Settings Entry
Use for low-frequency configuration.
Examples:
- Attendance Settings
- Fee Plans
- Library Policies

### Group Entry
Use for broader modules.
Examples:
- Students
- Fees & Finance
- Transport

---

# 8. Mobile Navigation Mapping Section

Each capability must define whether it can appear in mobile navigation.

Suggested fields:
- mobile_visible
- mobile_bottom_candidate
- mobile_more_group
- mobile_quick_action_candidate

Rules:
- only one or two role-critical actions should enter bottom nav
- all other items should go to More drawer
- bottom nav candidates must remain highly frequency-driven

---

# 9. Quick Actions Mapping Section

Each capability may define quick actions for dashboard/home use.

Suggested fields:
- quick_action_code
- label
- icon
- route
- required_feature
- target_roles

Examples:
- TAKE_ATTENDANCE
- COLLECT_FEE
- CHECKIN_VISITOR
- ISSUE_BOOK
- ADD_EXPENSE

Rules:
- only high-frequency actions qualify
- quick actions must be permission-gated
- quick actions must not appear if capability disabled

---

# 10. Route Guard Mapping Section

Every capability must define which routes depend on which features.

Suggested structure:
- route
- required_capability
- required_feature
- fallback_behavior

Examples:
- /attendance/take -> ATTENDANCE + attendance.mark
- /attendance/settings -> ATTENDANCE + attendance.settings
- /users -> USERS + users.view
- /users/new -> USERS + users.create

Fallback behaviors:
- redirect_dashboard
- access_denied
- capability_disabled_message

---

# 11. Page Action Mapping Section

The registry must define the UI actions controlled by each feature.

Suggested fields:
- page_code
- action_code
- required_feature
- behavior_if_denied

Examples:
- users_list -> add_user_button -> users.create -> hide
- users_list -> edit_user_action -> users.update -> hide
- users_list -> disable_user_action -> users.delete -> hide
- attendance_take -> save_attendance -> attendance.mark -> disable/hide
- expense_detail -> approve_expense -> expenses.approve -> hide

Behavior options:
- hide
- disable_with_tooltip
- read_only_mode

Recommended:
- hide for cleaner UI in most cases
- disable_with_tooltip for educational/admin contexts where discoverability matters

---

# 12. Settings Mapping Section

Each capability should define whether it contributes settings pages.

Suggested fields:
- settings_group
- settings_nav_label
- route
- required_feature

Examples:
- Settings > Attendance Settings
- Settings > Fee Plans
- Settings > Payroll Settings

Rules:
- company-managed masters go under Software Capabilities
- institution-managed configuration goes under Settings
- capability registry must define which side it belongs to

---

# 13. Reporting / Export Mapping Section

Each capability should define report-related access.

Suggested fields:
- report_entry_label
- required_feature_for_view
- required_feature_for_export
- export_types

Examples:
- attendance.report
- attendance.export
- finance.report
- finance.export

Rules:
- export permissions may be stricter than report view
- if module has reports, registry must define them

---

# 14. Demo Mode Rules Section

Each capability must define demo behavior.

Suggested fields:
- visible_in_demo
- interactive_in_demo
- save_blocked_in_demo
- restricted_actions_in_demo
- demo_conversion_prompt_points

Examples:
- ATTENDANCE visible in demo, interactive, save blocked
- SETTINGS visible partially, save blocked
- PAYROLL maybe hidden in demo
- STORE distribution visible, persist blocked

Rules:
- every capability must explicitly define demo strategy
- do not assume default behavior silently

---

# 15. Help / Guru Mapping Section

Each capability should define:
- help topics
- suggested Guru prompts
- guided onboarding hints

Examples for ATTENDANCE:
- "How do I take attendance?"
- "Show absent students"
- "Explain attendance modes"

Examples for FEES:
- "Show overdue fees"
- "How do I generate invoices?"
- "Explain fee structure setup"

This keeps capability additions discoverable and self-explaining.

---

# 16. Audit Requirements Section

Each capability must define whether changes require audit logging.

Suggested fields:
- audit_required
- audit_events
- sensitive_actions
- sensitive_reads

Examples:
- USERS -> permission changes audited
- PAYROLL -> all edits audited
- ATTENDANCE -> corrections audited
- SETTINGS -> config changes audited

Rules:
- if a capability affects permissions, money, compliance, or student records, auditing is usually required

---

# 17. Registry Template (Fill-in Structure)

Use this template whenever a new capability is introduced.

---

## Capability Identity
- capability_code:
- capability_name:
- description:
- module_code:
- category:
- owner_scope:
- default_status:
- feature_generation_mode:

## Scope
- software_level_control:
- tenant_level_control:
- campus_level_control:
- user_override_supported:

## Default Features
- view:
- create:
- update:
- delete:
- manage:
- settings:
- approve:
- export:
- report:
- other_custom_features:

## Role Defaults
- COMPANY_CEO:
- COMPANY_ASSOCIATE:
- CHAIRMAN_FOUNDER:
- SUPER_ADMIN:
- CAMPUS_ADMIN:
- PRINCIPAL:
- TEACHER:
- PARENT:
- STUDENT:
- OTHER_ROLES:

## Desktop Navigation
- root_group:
- root_link_label:
- root_action_entries:
- settings_entries:
- reports_entries:
- software_capabilities_entries:
- hidden_if_no_view:
- hidden_if_disabled:

## Mobile Navigation
- mobile_visible:
- mobile_bottom_candidate:
- mobile_more_group:
- mobile_quick_actions:

## Route Guards
- routes:
  - path:
  - required_feature:
  - fallback:

## Page Action Mapping
- page_actions:
  - page_code:
  - action_code:
  - required_feature:
  - denied_behavior:

## Demo Rules
- visible_in_demo:
- interactive_in_demo:
- write_blocked:
- special_demo_notes:

## Help / Guru
- help_topics:
- suggested_guru_prompts:

## Audit
- audit_required:
- audit_events:
- sensitive_actions:
- sensitive_reads:

---

# 18. Example Registration: USERS

## Capability Identity
- capability_code: USERS
- capability_name: Users
- description: User and account management
- module_code: users
- category: Administration
- owner_scope: SOFTWARE_AND_TENANT
- default_status: ENABLED
- feature_generation_mode: STANDARD

## Scope
- software_level_control: true
- tenant_level_control: true
- campus_level_control: false
- user_override_supported: true

## Default Features
- users.view
- users.create
- users.update
- users.delete
- users.manage

## Role Defaults
- SUPER_ADMIN: users.manage
- CAMPUS_ADMIN: users.view, users.create, users.update
- TEACHER: none
- PARENT: none

## Desktop Navigation
- root_group: Administration
- root_link_label: Users
- root_action_entries: none
- settings_entries: none
- software_capabilities_entries: none

## Mobile Navigation
- mobile_visible: limited
- mobile_bottom_candidate: false
- mobile_more_group: Administration

## Route Guards
- /users -> users.view
- /users/new -> users.create
- /users/:id/edit -> users.update

## Page Action Mapping
- users_list/add_button -> users.create -> hide
- users_list/edit_action -> users.update -> hide
- users_list/delete_action -> users.delete -> hide

## Demo Rules
- visible_in_demo: limited
- interactive_in_demo: partial
- write_blocked: true

## Help / Guru
- "How do I add a user?"
- "Show role permissions"

## Audit
- audit_required: true
- audit_events: create, update, delete, permission changes

---

# 19. Example Registration: STORE

## Capability Identity
- capability_code: STORE
- capability_name: Store Management
- description: Books, uniforms, shoes, kits, distribution
- module_code: store_management
- category: Operations
- owner_scope: SOFTWARE_AND_TENANT
- default_status: OPTIONAL
- feature_generation_mode: STANDARD_PLUS_CUSTOM

## Scope
- software_level_control: true
- tenant_level_control: true
- campus_level_control: optional
- user_override_supported: true

## Default Features
- store.view
- store.create
- store.update
- store.delete
- store.manage
- store.settings
- store.distribute
- store.inventory
- store.report

## Role Defaults
- SUPER_ADMIN: store.manage
- STORE_STAFF: store.view, store.distribute, store.inventory
- VENDOR: store.view, store.distribute
- PARENT: store.view

## Desktop Navigation
- root_group: Operations
- root_link_label: Store
- root_action_entries:
  - Distribution
- settings_entries:
  - Store Settings
- reports_entries:
  - Store Reports

## Mobile Navigation
- mobile_visible: true
- mobile_bottom_candidate: false
- mobile_more_group: Records
- mobile_quick_actions:
  - Distribute Items

## Route Guards
- /store -> store.view
- /store/distribution -> store.distribute
- /store/settings -> store.settings
- /store/inventory -> store.inventory

## Page Action Mapping
- distribution_page/mark_distributed -> store.distribute -> hide
- catalog_page/add_product -> store.create -> hide
- inventory_page/update_stock -> store.inventory -> hide

## Demo Rules
- visible_in_demo: true
- interactive_in_demo: true
- write_blocked: true

## Help / Guru
- "Show pending store items"
- "How do I distribute uniforms?"
- "Which students still have pending books?"

## Audit
- audit_required: true
- audit_events: product changes, distribution logs, stock changes

---

# 20. Codex Enforcement Rules

Codex must use this template every time a new module/capability is added.

Codex must not:
- add a module without a capability record
- add pages without route-feature mapping
- add menu items without capability gating
- add action buttons without feature checks
- expose demo writes for new modules by accident

Codex must:
- register capability
- generate or declare features
- register nav metadata
- register guards
- register page actions
- define demo behavior
- define help/Guru prompts

---

# 21. Non-Negotiable Rules

- every new module must use this template
- capability registration is mandatory
- navigation and UI behavior must derive from capability + feature mapping
- page actions must be permission-aware
- demo rules must be explicit
- help/Guru integration should be declared up front