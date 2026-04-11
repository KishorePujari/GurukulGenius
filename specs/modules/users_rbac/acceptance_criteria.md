# Users & RBAC Acceptance Criteria

- users can be created and managed
- one account can have multiple profiles
- roles can be assigned correctly
- role permissions are enforced in UI and API
- software defaults and institution overrides work
- user overrides work
- effective access resolves correctly
- profile switching updates permissions and navigation
- audit logs capture access changes
- unauthorized actions are blocked
- peer/higher role mutation attempts are blocked in:
  - software role matrix
  - institution role matrix
  - user override endpoints
- UI disables blocked role/account actions (read-only dither + tooltip)
