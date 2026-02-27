# AUTH_LOGIN Contract Summary

## Endpoints
- `POST /v1/auth/login`
- `POST /v1/auth/otp/verify`
- `POST /v1/auth/profile/select`
- `GET /v1/health`

## Demo responses
- Login may return `otpRequired=true`.
- OTP verify returns session token + profiles.
- Profile select updates active role/campus context.
