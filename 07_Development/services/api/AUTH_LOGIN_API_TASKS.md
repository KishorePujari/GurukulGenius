# AUTH_LOGIN API Tasks

## Endpoints
- `POST /v1/auth/login`
- `POST /v1/auth/otp/verify`
- `POST /v1/auth/refresh`
- `POST /v1/auth/logout`

## API Acceptance
- Mobile + password auth with rate limiting.
- Optional OTP flow based on institution toggle.
- Return profile list for multi-profile users.
- Return effective role/campus context metadata.
- Audit login success/failure and denial reasons.

## Security
- Hash verification and lockout policy.
- Device/session binding where required.
- Token expiry and refresh rotation.
