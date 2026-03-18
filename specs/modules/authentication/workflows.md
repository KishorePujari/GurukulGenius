# Authentication Workflows

## Login Workflow

1. User enters credentials
2. System validates credentials
3. System retrieves user roles
4. System identifies tenant
5. System issues access token
6. Client stores token
7. Client redirected to dashboard

---

## OTP Login Workflow

1. User enters mobile number
2. System sends OTP
3. User enters OTP
4. System validates OTP
5. Token issued

---

## Password Reset Workflow

1. User requests password reset
2. System sends reset link
3. User opens link
4. User sets new password

---

## Token Refresh Workflow

1. Client sends refresh token
2. System validates refresh token
3. New access token issued