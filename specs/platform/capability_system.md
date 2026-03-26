# Capability & Feature Control System

This document defines how Gurukul Genius controls:

- features
- modules
- permissions
- UI visibility

across:
- software level (global)
- tenant level (institution)
- role level
- user level

---

# 1. Core Concepts

## 1.1 Capability
A high-level feature/module.

Examples:
- USERS
- ATTENDANCE
- FEES
- STORE
- TRANSPORT
- NOTIFICATIONS
- AI_GURU

---

## 1.2 Feature
A granular permission/action under a capability.

Examples:

For USERS:
- users.view
- users.create
- users.update
- users.delete

For ATTENDANCE:
- attendance.view
- attendance.mark
- attendance.edit
- attendance.settings

---

## 1.3 Capability Hierarchy


Software Capability (global)
↓
Tenant Capability (institution)
↓
Role Permission
↓
User Override
↓
UI Rendering


---

# 2. Capability Levels

## 2.1 Software Level (Global)

Defined by platform owner.

Controls:
- whether feature exists at all

Example:
- STORE enabled → available for tenants
- STORE disabled → no tenant can use

---

## 2.2 Tenant Level

Institution-specific enable/disable.

Example:
- School A → STORE enabled
- School B → STORE disabled

---

## 2.3 Role Level

Defines what roles can do.

Example:
- Admin → users.manage
- Teacher → users.view

---

## 2.4 User Level

Override per user.

Example:
- allow/revoke specific feature

---

# 3. Data Model Design

## 3.1 capabilities

- id
- code (USERS, ATTENDANCE, etc.)
- name
- description
- is_active (software level)
- created_at

---

## 3.2 features

- id
- capability_id
- code (users.view, users.manage)
- name
- description
- created_at

---

## 3.3 tenant_capabilities

- id
- institution_id
- capability_id
- is_enabled

---

## 3.4 role_permissions

- id
- role_id
- feature_id
- is_allowed

---

## 3.5 user_overrides

- id
- user_id
- feature_id
- is_allowed

---

# 4. Capability Registration (VERY IMPORTANT)

Whenever a new capability is added:

Codex MUST:

1. Create capability entry
2. Auto-generate default features
3. Map capability to permissions
4. Seed role default permissions
5. Add page/navigation bindings
6. Add API guard checks
7. Add audit events for mutations
8. Run capability onboarding validation (`npm run check:capability-onboarding`) before merge

Non-negotiable automation guard:
- Every active permission in `rbac_permissions` must be mapped to at least one active capability via `capability_permission_map`.
- No new module/feature is complete until:
  - `product_capabilities` seed exists
  - PRODUCT `feature_flags` seed exists
  - capability-permission mapping exists
  - onboarding check passes

---

## 4.1 Standard Feature Set

For every capability:


<capability>.view
<capability>.create
<capability>.update
<capability>.delete
<capability>.manage


Optional:

<capability>.settings
<capability>.approve
<capability>.export


---

## 4.2 Example

Capability: USERS

Auto create:
- users.view
- users.create
- users.update
- users.delete
- users.manage

---

# 5. Effective Permission Resolution

When checking access:

Step order:

1. Check Software Capability
2. Check Tenant Capability
3. Check Role Permission
4. Check User Override

---

## 5.1 Logic


IF capability disabled at software → DENY

IF capability disabled at tenant → DENY

IF feature not allowed in role → DENY

IF user override exists → APPLY override

ELSE → ALLOW

Important enforcement:
- capability-disabled always denies access (software or tenant level)
- user `ALLOW` cannot bypass capability-disabled state
- user `REVOKE` must deny even when role allows


---

# 6. UI Behavior Rules

## 6.1 Menu Visibility

IF capability disabled → DO NOT SHOW menu

Example:
- STORE disabled → no sidebar entry

---

## 6.2 Screen Access

IF user lacks `.view`:
- block page access
- redirect

---

## 6.3 Action Visibility

| Permission | UI Behavior |
|----------|------------|
| view | show page |
| create | show "Add" button |
| update | show edit |
| delete | show delete |
| manage | full access |

---

## 6.4 Disabled Actions

If no permission:
- hide OR disable
- show tooltip:
  "You don’t have permission"

---

# 7. Sidebar Control

Sidebar must be dynamic.

Driven by:
- capability enabled
- role permissions

---

## Example

### Admin
- Users
- Attendance
- Fees
- Store

### Teacher
- Attendance
- Homework

### Parent
- Attendance
- Fees

---

# 8. API Enforcement

Every API must validate:

- capability enabled
- feature permission

Standard denial codes:
- capability disabled: `CAPABILITY_DISABLED`
- permission denied: `RBAC_DENIED`

---

## Example


POST /users

Requires:
users.create


---

# 9. Codex Enforcement Rules

Codex MUST:

## 9.1 When adding module
- create capability
- create features

## 9.2 When adding screen
- map to feature

## 9.3 When adding API
- attach permission

## 9.4 When generating UI
- check feature before rendering

---

# 10. Feature Flag Extension (Future)

Capabilities can support flags:

- beta features
- AI modules
- premium features

---

# 11. Audit Requirements

Track:
- capability enable/disable
- permission changes
- user overrides

---

# 12. Example Flow

## Scenario

STORE disabled at tenant

Result:
- no sidebar item
- no API access
- no UI rendering

---

## Scenario

Teacher has:
- attendance.view

Result:
- can see attendance
- cannot mark/edit

---

# 13. Non-Negotiable Rules

- no hardcoded feature access
- all UI must respect capability
- all APIs must enforce permission
- sidebar must be dynamic
- Codex must auto-generate features
