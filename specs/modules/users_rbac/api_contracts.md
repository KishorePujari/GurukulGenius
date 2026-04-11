# Users & RBAC API Contracts

Base:
`/v1/auth` (implemented)

Note:
- `/v1/users-rbac` remains target module namespace for future consolidation.
- Current production endpoints below are authoritative.

Compatibility note:
- Current implementation may expose `/v1/security/rbac/*` and `/v1/security/users/*` endpoints.
- This document is the target module contract.

## Users (implemented)
- `GET /users/institutions`
- `GET /users/roles`
- `GET /users/campuses`
- `GET /users`
- `POST /users/upsert`

`GET /users` response additions:
- `primaryCampusId`, `primaryCampusName`
- `campusIds[]`, `campusNames[]` (effective multi-campus scope for modify dialog)

`POST /users/upsert` request highlights:
- `campusIds[]` optional multi-campus assignment set
- `primaryCampusId` optional default campus (must belong to assigned/allowed campuses)
- backend behavior:
  - validates institution campus ownership
  - persists campus scope in `auth_profile_campuses`
  - deactivates removed mappings and upserts selected ones

---

## Profiles (target)
- GET /users/{id}/profiles
- POST /users/{id}/profiles
- PUT /profiles/{id}
- PATCH /profiles/{id}/default

---

## Roles (implemented via users/roles + platform role screens)
- GET /roles
- POST /roles
- GET /roles/{id}
- PUT /roles/{id}

---

## Role Permissions
- GET /roles/{id}/permissions
- PUT /roles/{id}/permissions
- GET /permissions/catalog

---

## Tenant Overrides
- GET /institutions/{institutionId}/role-overrides
- PUT /institutions/{institutionId}/role-overrides
- PUT /institutions/{institutionId}/roles/{roleCode}/permissions/{permissionCode}
- DELETE /institutions/{institutionId}/roles/{roleCode}/permissions/{permissionCode}

Enforcement notes (implemented):
- backend rejects peer/higher target role mutations with 403-style error payload:
  - `Not allowed to modify peer or higher roles`
- institution-scoped role updates use target institution + actor hierarchy check.

---

## User Overrides
- GET /users/{id}/overrides
- PUT /users/{id}/overrides
- DELETE /users/{id}/overrides/{permissionCode}

Enforcement notes (implemented):
- list/preview/upsert endpoints reject inaccessible targets:
  - `Not allowed to modify users with peer or higher roles`
- search endpoint excludes accounts the actor cannot manage.

---

## Effective Access (implemented)
- GET /users/{id}/effective-access
- GET /me/effective-access
- GET /me/capability-status

Current implemented RBAC split:
- software matrix: `GET /v1/security/rbac/software/matrix`
- software role mutation: `PUT /v1/security/rbac/software/role-permission`
- software reset: `PUT /v1/security/rbac/software/role-permission/reset`
- institution matrix: `GET /v1/security/rbac/matrix?institutionId=...`
- institution role mutation: `PUT /v1/security/rbac/role-permission`
- institution reset: `PUT /v1/security/rbac/role-permission/reset`

---

## Audit
- GET /audit/access
- GET /audit/profile-switches
- GET /audit/rbac-mutations
