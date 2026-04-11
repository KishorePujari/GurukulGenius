# Authentication Module — Technical Spec

## Backend surface
- Route: `api/src/routes/auth.ts`
- Services: auth and context resolution logic in service layer

## Key rules
- Token issuance and reuse in shell/API calls.
- Profile/role context determines downstream access.
- No direct module access without valid token.
- First-login/admin-reset accounts must carry `force_password_change` and cannot access business APIs until password update succeeds.
- Login/OTP/refresh responses must include `requiresPasswordChange`.
- Middleware must enforce `PASSWORD_CHANGE_REQUIRED` for protected endpoints while force flag is true.
- Forgot-password must support OTP-disabled recovery verification (identity + DOB) before reset token issue.
- Admin approval request path must be supported for OTP-disabled recovery fallback.

## Security
- Secrets from environment variables.
- Session/token checks before protected route execution.
- Audit every force-flag transition and password-change completion.
