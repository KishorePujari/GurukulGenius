# Authentication — API Contracts

User creation requires an explicit temporary password (12-120 characters).
Omit defaultPassword when editing an account without a reset.

GET /v1/auth/me/bootstrap accepts a bearer session and returns the existing
context plus a compact snapshot of effective permissions and feature flags.
Requires-password-change sessions receive no snapshot. This response is
no-store; each page verifies current access. Existing context and detailed
effective-access routes remain available.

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
- `POST /password/reset/recovery`
- `POST /password/reset/approval/request`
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
- `POST /password/reset/recovery`: `{ mobile, identityType, identityValue, dateOfBirth, institutionCode? }`
- `POST /password/reset/approval/request`: `{ mobile, identityType?, identityValue?, dateOfBirth?, reason? }`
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
- verifies mobile + identity + DOB against resolved institution context before issuing reset token
- `institutionCode` may be accepted as optional compatibility input but is not required by current UI

## RBAC notes
- User-management endpoints require elevated access (company/high admin roles).
- `GET /users` should return campus scope data for modify dialog:
  - `primaryCampusId`, `primaryCampusName`
  - `campusIds[]`, `campusNames[]`
- `POST /users/upsert` accepts:
  - `campusIds[]` (multi-campus access set)
  - `primaryCampusId` (default campus within assigned set)

## Error contract additions

- `PASSWORD_CHANGE_REQUIRED`
  - returned by protected APIs when account still has forced password change flag
  - client should redirect to first-login password change screen
## Mobile offline policy (Phase 102)

Authenticated profile responses include `offlineAccessDays` (integer 1–7)
and `verifiedAtMs` (database epoch milliseconds). Mobile clients consume them
only from native login, OTP verification, profile selection and token rotation
responses. Neither field is accepted as authority in an API request.

## Phase 103

Password and OTP requests from native clients include installation
{id: UUID, platform: Android or iOS, resumeProfile?: UUID}. Resolve the
optional recovery preference only among the account's active profiles.
POST /v1/security/mobile-access requires an authenticated session and
institutionId. Read with page (1-based, 20 results); write with change
{days: 1..7} or {deviceId: UUID, blocked: boolean}. Use the school-local
registry row ID, never the installation identifier. Audit successful writes.
