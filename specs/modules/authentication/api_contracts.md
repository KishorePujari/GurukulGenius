# Authentication — API Contracts

Base: `/v1/auth`

## Endpoints
- `GET /` health
- `GET /login/options`
- `POST /login`
- `POST /otp/request`
- `POST /otp/verify`
- `POST /profile/select`
- `GET /me/context`
- `GET /roles`
- `GET /me/effective-access`
- `POST /password/change`
- `POST /password/reset/request`
- `POST /password/reset/confirm`
- `POST /refresh`
- `POST /logout`
- `GET /users/institutions`
- `GET /users/tenants`
- `GET /users/roles`
- `GET /users/campuses`
- `GET /users`
- `POST /users/upsert`

## Request skeletons
- `GET /login/options`: `?mobile=9999999999`
- `POST /login`: `{ mobile, password }`
- `POST /otp/request`: `{ mobile }`
- `POST /otp/verify`: `{ mobile, otp }`
- `POST /profile/select`: `{ token, profileId }`
- `POST /password/change`: `{ token, currentPassword, newPassword }`
- `POST /password/reset/request`: `{ mobile }`
- `POST /password/reset/recovery`: `{ mobile, institutionCode, identityType, identityValue, dateOfBirth }`
- `POST /password/reset/confirm`: `{ mobile, resetToken, newPassword }`
- `POST /refresh`: `{ refreshToken }`
- `POST /logout`: `{ token }`

## Response shape
- Success: `{ ok: true, ... }`
- Failure: `{ ok: false, error }`

## Auth response extensions (mandatory)

`POST /login`, `POST /otp/verify`, and `POST /refresh` must return:

- `requiresPasswordChange: boolean`

When true:

- client must route user to first-login password change
- normal app screens and protected APIs are blocked until password is changed

`POST /password/reset/confirm` behavior:

- marks reset token as used
- sets account `requiresPasswordChange = true` for next login

`POST /password/reset/recovery` behavior:

- used when OTP option is not available for the account institution
- verifies mobile + institution + identity + DOB before issuing reset token

## RBAC notes
- User-management endpoints require elevated access (company/high admin roles).

## Error contract additions

- `PASSWORD_CHANGE_REQUIRED`
  - returned by protected APIs when account still has forced password change flag
  - client should redirect to first-login password change screen
