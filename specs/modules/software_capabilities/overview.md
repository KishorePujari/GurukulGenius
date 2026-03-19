# Software Capabilities Overview

The Software Capabilities module controls which modules and features exist, who can use them, and whether they are enabled globally or per institution.

This module is the platform control center for:

- global capability registry
- feature generation
- software-level enable/disable
- tenant-level override
- dependency validation
- capability audit
- future plan/tier mapping

It is a foundational SaaS control module.

---

# Purpose

This module ensures that Gurukul Genius behaves like a configurable platform instead of a hardcoded application.

It enables:

- turning modules on/off globally
- turning modules on/off per institution
- hiding menu items automatically
- blocking page and API access automatically
- generating default features for new capabilities
- future premium plan control

---

# Core Concepts

## Capability
A top-level product feature or module.

Examples:
- USERS_RBAC
- ATTENDANCE
- FEES
- STORE
- TRANSPORT
- LMS
- GURU
- NOTIFICATIONS_SMS

## Feature
A granular permission/action under a capability.

Examples:
- attendance.view
- attendance.mark
- attendance.settings
- fees.collect
- users.create

## Global Capability State
Whether the platform supports the capability at all.

## Tenant Capability State
Whether a particular institution can use the capability.

## Effective Capability
A capability is available only when:
1. globally enabled
2. enabled for tenant
3. user has required permission

---

# Layers of Control

## 1. Software Level
Controlled by company roles only.

Purpose:
Decide what exists in the platform.

## 2. Tenant Level
Controlled by company roles and selected institution admins.

Purpose:
Decide what a specific institution can use.

## 3. Role & User Level
Controlled by RBAC system.

Purpose:
Decide what each user can see and do.

---

# Examples

## Example 1: SMS
If SMS is disabled globally:
- no institution can enable it
- SMS menu/options disappear
- SMS APIs blocked

If SMS is enabled globally but disabled for tenant:
- that institution cannot use SMS
- SMS UI hidden for that institution

## Example 2: Store Management
If STORE enabled globally and for tenant:
- menu may appear
- pages accessible only if role/user has `store.view`

If STORE disabled for tenant:
- sidebar entry hidden
- APIs blocked
- dashboards exclude store widgets

---

# Goals

- centralize capability control
- eliminate hardcoded feature exposure
- keep UI and API behavior aligned
- support future product packaging
- make Codex capability-aware by default

---

# Scope

This module includes:

- global capability registry
- feature auto-generation rules
- tenant overrides
- dependency rules
- audit logs
- capability reports

This module does not directly own:
- authentication
- detailed RBAC matrices
- shell rendering

It integrates with those systems.