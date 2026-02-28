# Access Control UI Rules

This document is the single source of truth for permission-driven UI behavior in Gurukul Genius pages.

## Core Principle

- Backend authorization is mandatory and always final.
- UI must reflect access level clearly:
  - `read`: user can view data.
  - `manage`: user can create/update/delete.

## Mandatory UI Behavior

For any action that changes data (`Add`, `Edit`, `Activate/Deactivate`, `Save`, `Delete`):

1. Keep the control visible (do not hide by default).
2. Disable it when user lacks manage access.
3. Apply dithered visual state (`readonly-dither`).
4. Add tooltip/title message explaining read-only restriction.
5. Guard handler function and return with message if user is read-only.

## Hard-Gated Pages

Some pages are not read-only pages for non-eligible roles; they must redirect to dashboard:

- `company_config.html`: only company roles
- `institution_management.html`: only company roles
- `departments_master.html`: only company roles
- `designations_master.html`: only company roles
- `roles_master.html`: only company roles

Rule: if backend returns not allowed, or page-level manage flag is false for these hard-gated screens, redirect to dashboard immediately.

## Reusable Helpers

Use these shared helpers from `window.GGShell`:

- `applyReadOnlyState(element, isReadOnly, reason)`
- `denyIfReadOnly(isReadOnly, onDeny, reason)`

## Backend Contract

Each management list API should return `canManage` boolean.

- `canManage = true`: enable modify controls.
- `canManage = false`: keep controls visible but disabled/dithered.

For module routes/services:

1. Enforce `view` permission at route/service entry.
2. Enforce `manage` permission for mutating actions.
3. Never rely on frontend-only checks.

## Page Implementation Checklist

When creating/updating any page:

1. Read `canManage` (or equivalent) from API response.
2. Apply `applyReadOnlyState` to top-level action controls.
3. Render row-level action buttons in disabled state for read-only users.
4. Add guard in every mutating function with `denyIfReadOnly`.
5. Ensure backend endpoint still validates permissions independently.

## Current Pages Aligned

- Institution Management
- Campus Management
- Software Capabilities
- Institution Capability Overrides
- Role Access (RBAC)
- Boards Master
- Subjects Master
- Qualifications Master
- Departments Master
- Designations Master
- Roles Master

Add new pages to this list after implementation.

## Permission Catalog

Module permission catalog is seeded via:

- `/api/sql/migrations/015_module_permission_catalog.sql`
