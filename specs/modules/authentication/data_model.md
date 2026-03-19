# Authentication Data Model

## auth_accounts

Fields:

- id
- mobile
- password_hash
- is_active
- is_locked
- failed_attempts
- last_login_at
- force_password_change (boolean, default false)
- force_password_change_set_at (timestamp, nullable)
- force_password_change_reason (text, nullable)
- password_state (enum/text: DEFAULT_ASSIGNED | ADMIN_RESET | RESET_REQUIRED | USER_SET)
- password_changed_at (timestamp, nullable)
- created_at
- updated_at

---

## auth_profiles

Fields:

- id
- account_id
- institution_id
- campus_id
- display_name
- profile_type
- is_default
- is_active
- created_at
- updated_at

---

## auth_profile_roles

Fields:

- id
- profile_id
- role_id
- is_primary
- is_active
- created_at
- updated_at

---

## auth_sessions

Fields:

- id
- account_id
- active_profile_id
- access_token_hash
- refresh_token_hash
- expires_at
- refresh_expires_at
- revoked_at
- created_at

---

## auth_otps

Fields:

- id
- account_id
- purpose
- otp_hash
- expires_at
- consumed_at
- created_at

---

## auth_password_reset_tokens

Fields:

- id
- account_id
- token_hash
- expires_at
- used_at
- created_at
