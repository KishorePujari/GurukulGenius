# Authentication Workflows

## Switching context

The shared header lists authorized school, campus and role combinations. Single choices
are automatic. A separate selector appears for multiple linked children. Migration
233 separates role and campus grants into profiles while keeping one management entry.

Online, the server verifies the target profile against the signed-in account and
records the selection. A successful switch reloads the dashboard. The child selection
is scoped to the school and profile and must match a linked student.

On Android and iOS, check gateway availability before requiring a live switch.
An outage opens a matching, unexpired encrypted workspace, not a new session.
An explicit authorization denial must not be treated as an outage. Saved roles
can queue authorized attendance, leave and support requests. Sync pending work
before changing the live profile; changing active permissions requires connectivity.

Regression checks from `api`: `npx tsx scripts/check-profile-contexts.ts` (local test
database, rolled back), `node scripts/check-navigation.cjs` and
`node scripts/check-school-workspaces.mjs`.

## Login Workflow

1. User enters credentials
2. System validates credentials
3. System retrieves user roles
4. System identifies tenant
5. System issues access token
6. System returns `requiresPasswordChange` in auth response
7. Client stores token
8. If `requiresPasswordChange = true`, redirect to first-login password change screen
9. If `requiresPasswordChange = false`, redirect to dashboard

---

## OTP Login Workflow

1. User enters mobile number
2. System sends OTP
3. User enters OTP
4. System validates OTP
5. Token issued with `requiresPasswordChange`
6. If `requiresPasswordChange = true`, force first-login password change
7. Else proceed to dashboard

---

## First Login Password Change Workflow

1. Account is created/reset with institution default/admin-set password
2. System sets `force_password_change = true`
3. User logs in using password or OTP
4. Client is redirected to first-login password change screen
5. User changes password successfully
6. System sets:
   - `force_password_change = false`
   - `password_state = 'USER_SET'`
   - `password_changed_at = NOW()`
7. User is allowed to access normal app routes

---

## Forced Password Change Enforcement Workflow

1. Auth middleware reads session account context
2. If `force_password_change = true`, block protected business APIs
3. Allow only safe auth endpoints:
   - auth context
   - password change
   - logout
4. Return consistent error: `PASSWORD_CHANGE_REQUIRED`
5. Client routes user back to first-login password change screen

---

## Password Reset Workflow

1. User requests password reset
2. System sends reset token/link
3. User opens link/screen
4. User sets new password
5. System marks reset token as used
6. System sets `force_password_change = true` and `password_state = RESET_REQUIRED`
7. User logs in
8. System redirects user to first-login password change screen
9. User changes password in-app and force flag is cleared

## OTP-Disabled Recovery Workflow

1. User opens forgot-password page
2. System checks `/auth/login/options` for OTP availability
3. If OTP is disabled, user must provide:
   - identity type + value
   - date of birth
4. System verifies identity against student/staff records linked to the mobile and institution context
5. On successful verification, reset token is issued
6. User completes reset using token and new password
7. Account remains `requiresPasswordChange = true` until in-app password change is completed after login

## OTP-Disabled Admin Approval Workflow

1. User opens forgot-password page
2. User enters mobile and (optional) identity details/reason
3. User clicks `Request Admin Approval`
4. System raises approval request for institution admin roles
5. Admin processes request and resets account via user-management flow
6. Account is forced to change password on next successful login

---

## Token Refresh Workflow

Mobile password/OTP login keeps credentials in Android encrypted preferences
or iOS passcode-protected Keychain. Phase 91 shells expose a local session
reference to the WebView. Older builds use an in-memory access token until
upgraded. Refresh is requested only when needed. Browser storage holds profile
metadata and a random local session reference. Demo and password-change
credentials are temporary. With no device lock, no persistent login is saved.
Previously stored WebView credentials require a fresh login after upgrade.

Returning from the background requires system biometrics or device credentials
for a saved session. Device authentication is not a replacement for server
login. At startup the app verifies active profile and permissions through
bootstrap. Expiring credentials rotate through the central refresh endpoint;
concurrent requests share one rotation. The local reference survives rotation.
Sign-out clears native credentials and cancels pending local uploads. Server
revocation requires connectivity; offline sign-out only clears the device.

Test both physical platforms with and without a screen lock. Verify cancellation
keeps school content hidden, a successful unlock restores the intended profile,
and revoked sessions and mandatory password changes cannot reach the dashboard.
Start in airplane mode to check the read-only pending count and optional recent
calendar count, then reconnect and retry. No offline access to live modules.

1. Client sends refresh token
2. System validates refresh token
3. New access token issued
4. Response includes `requiresPasswordChange` flag so client can enforce redirect if needed
