# Authentication Module — Technical Spec

## Backend surface
- Route: `api/src/routes/auth.ts`
- Services: auth and context resolution logic in service layer

## Key rules
- Token issuance and reuse in shell/API calls.
- Profile/role context determines downstream access.
- No direct module access without valid token.

## Security
- Secrets from environment variables.
- Session/token checks before protected route execution.
