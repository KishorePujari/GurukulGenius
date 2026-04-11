# Users & RBAC UI Behavior

## User List
- table on desktop
- card list on mobile
- filter by role, institution, status
- filter by campus (against effective campus mapping, not only primary campus)

## User Modify Dialog
- Campus Access uses multi-select checkboxes.
- Primary Campus dropdown is derived from selected campus access only.
- Edit mode preloads full `campusIds[]` set.
- Save preserves complete campus scope; toggle active must not drop campus mappings.
- Campus column in list can show multiple campuses as comma-separated names.

---

## Role Permission Matrix
- capability-grouped matrix
- sticky headers on desktop
- search by feature code/label
- role cells that target peer/higher roles are non-interactive and show tooltip reason

---

## Effective Access Preview
- show source of permission:
  - software default
  - institution override
  - user override

## User Overrides Screen
- search list hides accounts the current actor cannot manage
- select/apply is disabled for peer/higher role targets
- backend remains source of truth (UI mirrors policy)

---

## UX Rules
- risky changes require confirmation
- destructive actions clearly labeled
- show read-only mode when user can view but not manage
- avoid overwhelming non-company roles with platform-wide controls
