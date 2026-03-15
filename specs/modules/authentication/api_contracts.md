# Authentication — API Contracts

Base: `/v1/auth`

## Endpoints
- `GET /` health
- `POST /login`
- `POST /otp/request`
- `POST /otp/verify`
- `POST /profile/select`
- `GET /me/context`
- `GET /roles`
- `GET /me/effective-access`
- `POST /password/change`
- `GET /users/institutions`
- `GET /users/tenants`
- `GET /users/roles`
- `GET /users/campuses`
- `GET /users`
- `POST /users/upsert`

## Request skeletons
- `POST /login`: `{ mobile, password }`
- `POST /otp/request`: `{ mobile }`
- `POST /otp/verify`: `{ mobile, otp }`
- `POST /profile/select`: `{ token, profileId }`
- `POST /password/change`: `{ token, currentPassword, newPassword }`

## Response shape
- Success: `{ ok: true, ... }`
- Failure: `{ ok: false, error }`

## RBAC notes
- User-management endpoints require elevated access (company/high admin roles).
