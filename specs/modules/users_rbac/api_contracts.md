# Users & RBAC API Contracts

Base:
`/v1/users-rbac`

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

---

## Tenant Overrides
- GET /institutions/{institutionId}/role-overrides
- PUT /institutions/{institutionId}/role-overrides

---

## User Overrides
- GET /users/{id}/overrides
- PUT /users/{id}/overrides

---

## Effective Access
- GET /users/{id}/effective-access
- GET /me/effective-access

---

## Audit
- GET /audit/access
- GET /audit/profile-switches