# Users & RBAC Technical Spec

## Backend Responsibilities
- resolve effective access
- merge software defaults + institution overrides + user overrides
- expose permission checks to all modules
- support profile switching
- support audit logging
- enforce capability gate before permission evaluation

---

## Effective Access Resolution Order
1. capability enabled globally
2. capability enabled for tenant
3. role default permission
4. institution override
5. user override

Override rule:
- Migration 092 grants COMPANY_CEO every active software permission, including new and reactivated permissions. Software defaults for this role cannot be revoked or reset. Capability gates, tenant scoping and explicit overrides still apply.
- user `REVOKE` beats role/institution `ALLOW`
- user `ALLOW` cannot bypass capability-disabled state

---

## Recommended Services
- userService
- profileService
- roleService
- permissionService
- effectiveAccessService
- accessAuditService

---

## Cache Considerations
Effective permissions may be cached briefly per active profile/session, but must refresh after:
- role permission update
- institution override update
- user override update
- profile switch

---

## Security
- all RBAC admin actions require audit
- permission mutation routes require strong authorization
- sensitive actions should capture reason where applicable
- hierarchy guardrails are enforced in service layer (not UI-only):
  - role mutation endpoints reject peer/higher target roles
  - user override endpoints reject peer/higher target accounts
  - search/list endpoints filter out unmanageable targets

---

## UI Model

Must provide separate control surfaces:

1. software RBAC defaults (platform baseline)
2. institution RBAC overrides
3. user grant/revoke special overrides

Each page must display effective-source tags (`GLOBAL`, `INSTITUTION`, `USER`).

Current route split:
- software baseline API surface: `/v1/security/rbac/software/*`
- institution override API surface: `/v1/security/rbac/*` (with `institutionId`)
