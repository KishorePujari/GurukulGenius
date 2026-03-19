# Authentication Acceptance Criteria

Authentication module is complete when:

- users can login
- OTP login works
- password reset works
- tokens issued correctly
- sessions stored securely
- tenant identified correctly
- roles loaded correctly
- logout invalidates session
- UI responsive
- OTP switch is always visible on login; OTP mode is blocked when institution/software does not allow OTP
- OTP flow enforces send-first UX: Send OTP -> Enter OTP -> Verify OTP and Login
- account created with institution default password has `force_password_change = true`
- login/otp/refresh responses include `requiresPasswordChange`
- when `requiresPasswordChange = true`, user is redirected to first-login password change screen
- protected APIs deny with `PASSWORD_CHANGE_REQUIRED` until password is changed
- successful password change clears force flag and updates password state/timestamp
- forgot password completion sets force flag and requires in-app password change before module access
- forgot-password has dedicated page and no inline panel in login page
- when OTP is disabled, reset request requires institution recovery verification (institution + identity + DOB)
