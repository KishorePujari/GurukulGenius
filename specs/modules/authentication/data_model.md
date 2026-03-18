# Authentication Data Model

## users

Fields:

- id
- institution_id
- campus_id
- name
- email
- mobile
- username
- password_hash
- role_id
- status
- created_at

---

## roles

Fields:

- id
- role_code
- role_name
- role_type

---

## user_sessions

Fields:

- id
- user_id
- access_token
- refresh_token
- device_type
- device_id
- created_at
- expires_at

---

## otp_requests

Fields:

- id
- mobile
- otp_code
- expires_at
- used

---

## password_reset_tokens

Fields:

- id
- user_id
- token
- expires_at