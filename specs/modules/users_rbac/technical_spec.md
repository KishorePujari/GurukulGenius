# Users & RBAC Technical Spec

## Backend Responsibilities
- resolve effective access
- merge role defaults + tenant overrides + user overrides
- expose permission checks to all modules
- support profile switching
- support audit logging

---

## Effective Access Resolution Order
1. capability enabled globally
2. capability enabled for tenant
3. role default permission
4. institution override
5. user override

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
- tenant override update
- user override update
- profile switch

---

## Security
- all RBAC admin actions require audit
- permission mutation routes require strong authorization
- sensitive actions should capture reason where applicable