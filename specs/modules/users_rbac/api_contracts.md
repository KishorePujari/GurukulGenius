# Users & RBAC — API Contracts

## Users (auth module)
Base: `/v1/auth`
- `GET /users/institutions`
- `GET /users/roles`
- `GET /users/campuses`
- `GET /users`
- `POST /users/upsert`

## Access control (security module)
Base: `/v1/security`
- `GET /capabilities`
- `PUT /capabilities/software`
- `PUT /capabilities/institution`
- `GET /rbac/matrix`
- `PUT /rbac/role-permission`
- `PUT /rbac/role-permission/reset`
- `GET /users/search`
- `GET /users/overrides`
- `PUT /users/overrides`
- `GET /users/access-preview`
- `GET /audit/sensitive`
- `GET /audit/institutions`

## RBAC
- API is the source of truth for permission checks; UI visibility alone is not enough.
