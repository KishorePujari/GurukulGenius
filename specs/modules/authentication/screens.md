# Authentication Screens

## Login Screen

Users enter credentials.

Fields:

- mobile
- Password or OTP switch - Always Show the switch but Enable this switch option only if OTP Software capability is enabled at software level and not disabled at instituion level. Otherwise, only password option.

- if OTP is disabled and user try to switch show a message saying, "OTP Option is not enabled by your institution". 

- if password is selected 
    - password 
    - login button

    - If account has `force_password_change = true`, user must be redirected to **Change Password (First Login)** screen after successful authentication and before dashboard access.

- if OTP is selected
    - Step 1: Send OTP button
    - Step 2: Enter OTP option (enable input only after OTP is sent)
    - Show resend cooldown as "Resend in 30s", then show "Resend OTP"
    - Verify OTP and login.

    - If account has `force_password_change = true`, user must be redirected to **Change Password (First Login)** screen after successful OTP verification and before dashboard access.
    - Otherwise, go to Dashboard page.

- forgot password link

- a small "Demo mode" link , for more details look at /specs/modules/demo_mode folder.

Mobile features:

- biometric login / Or what ever the option set for mobile unlock like pattern unlock or pin

---

## Change Password (First Login) Screen

Shown when account-level force flag is true.

Fields:

- current password (or just new password for OTP-authenticated flow)
- new password
- confirm password

Rules:

- min length and complexity rules
- new and confirm must match
- cannot proceed to dashboard until password change is successful

Actions:

- Change Password
- Logout (optional)

## Password Reset Request Screen

Fields:

- mobile

Actions:

- verify identity
- request admin approval
- when identity verification succeeds, enable new password + confirm password fields and final reset submit

OTP-disabled recovery verification fields:
- identity type (student admission / staff employee code)
- identity value
- date of birth
- optional reason (for admin approval request)

Notes:
- institution code is not a required user input on forgot-password screen
- UI can still include hidden institution context resolved from account/profile when available
---

## Password Reset Screen

Fields:

- new password
- confirm password

Rules:

- minimum length
- complexity rules

After successful reset:

- set `force_password_change = true` and `password_state = RESET_REQUIRED`
- route user to login screen with success message

---

## Session Expired Screen

Displayed when token expires.

Actions:

- re-login
