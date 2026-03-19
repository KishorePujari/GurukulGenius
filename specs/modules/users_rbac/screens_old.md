# Users & RBAC Module — Screens

## Implemented screens
- `users.html`
- `rbac_matrix.html`
- `user_access_overrides.html`
- `access_debug.html`
- `access_audit.html`
- `class_assignment_roles_institution.html`

## Current workflows
- User create/update and role assignment.
- Role-feature matrix management.
- User-level permission override.
- Access visibility/debug + audit browsing.

## Password policy behavior (for create/reset)

- User create/edit screen must include reset/default password intent:
  - `Use Institution Default Password` (recommended for bulk onboarding)
  - `Set Temporary Password`
- On create/reset via admin:
  - set account `force_password_change = true`
  - set `password_state = DEFAULT_ASSIGNED` or `ADMIN_RESET`
- UI should display a non-editable indicator in user details:
  - `Password Change Required: Yes/No`

## Notes
- Error messaging normalization is ongoing across all forms.
