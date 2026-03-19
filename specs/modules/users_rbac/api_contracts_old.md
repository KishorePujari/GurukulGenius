# Users & RBAC — API Contracts

## Users (auth module)
Base: `/v1/auth`
- `GET /users/institutions`
- `GET /users/roles`
- `GET /users/campuses`
- `GET /users`
- `POST /users/upsert`

## User upsert payload extension

`POST /users/upsert` supports admin password provisioning policy:

- `defaultPassword` (string, optional)
- `forcePasswordChange` (boolean, optional; defaults true for admin-set/default passwords)
- `passwordState` (optional enum: `DEFAULT_ASSIGNED | ADMIN_RESET`)

Server enforcement:

- if admin sets/overwrites password, force flag must be true unless explicitly waived by policy
- account should return force-change state in user detail/list responses when required by UI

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

## Forced password change protection

- Protected business APIs must return `PASSWORD_CHANGE_REQUIRED` while force flag is true.
- Allowed APIs during forced-change state:
  - auth context
  - password change/reset confirm
  - logout
