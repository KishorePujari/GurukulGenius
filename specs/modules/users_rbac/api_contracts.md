# Users & RBAC API Contracts

Base:
`/v1/users-rbac`

Compatibility note:
- Current implementation may expose `/v1/security/rbac/*` and `/v1/security/users/*` endpoints.
- This document is the target module contract.

## Users
- GET /users
- POST /users
- GET /users/{id}
- PUT /users/{id}
- PATCH /users/{id}/status

---

## Profiles
- GET /users/{id}/profiles
- POST /users/{id}/profiles
- PUT /profiles/{id}
- PATCH /profiles/{id}/default

---

## Roles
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

---

## User Overrides
- GET /users/{id}/overrides
- PUT /users/{id}/overrides
- DELETE /users/{id}/overrides/{permissionCode}

---

## Effective Access
- GET /users/{id}/effective-access
- GET /me/effective-access
- GET /me/capability-status

---

## Audit
- GET /audit/access
- GET /audit/profile-switches
- GET /audit/rbac-mutations
