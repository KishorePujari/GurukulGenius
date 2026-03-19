# Users & RBAC Overview

The Users & RBAC module controls identity, access, and authorization in Gurukul Genius.

It is responsible for:

- user account lifecycle
- role assignment
- profile-based access
- role permissions
- tenant-level role overrides
- user-level permission overrides
- effective permission resolution
- access auditability

This module is foundational and affects all other modules.

---

# Scope

Includes:

- user accounts
- profiles
- roles
- permissions/features
- role-feature mapping
- institution overrides
- user overrides
- access review
- permission audit logs

Does not directly own:
- software capability master registry
- sidebar engine rendering
- authentication token issuance

Those integrate with this module.

---

# Key Concepts

## Account
A login identity.

## Profile
A scoped role-context under an institution/campus.

## Role
A named access group such as:
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL
- TEACHER
- PARENT

## Feature Permission
Granular access like:
- users.view
- attendance.mark
- fees.collect

## Tenant Override
Institution-level allow/revoke adjustment to role defaults.

## User Override
Per-user allow/revoke adjustment.

---

# Goals

- centralize authorization logic
- support multi-tenant and multi-role behavior
- keep UI and APIs aligned
- allow SaaS-style flexibility
- provide complete audit trail