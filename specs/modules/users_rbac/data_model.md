# Users & RBAC Data Model

## auth_accounts

- id
- login_type
- mobile
- email
- password_hash
- status
- last_login_at
- created_at
- updated_at

---

## auth_profiles

- id
- account_id
- institution_id
- campus_id nullable
- role_code
- display_name
- is_default
- status
- created_at
- updated_at

Purpose:
One account may have multiple profiles.

---

## auth_profile_campuses

- profile_id
- campus_id
- is_active
- created_at
- updated_at

Purpose:
- Stores effective campus scope per profile (multi-campus access).
- `auth_profiles.campus_id` remains primary/default campus.
- Users page modify flow updates this mapping set atomically.

---

## rbac_roles

- id
- role_code
- role_name
- role_scope (COMPANY / INSTITUTION / CAMPUS / SELF)
- description
- status
- created_at
- updated_at

---

## rbac_permissions

- id
- feature_code
- feature_name
- capability_code
- description
- status
- created_at
- updated_at

---

## rbac_role_permissions

- id
- role_id
- permission_id
- is_allowed
- created_at
- updated_at

---

## rbac_institution_role_permissions

- id
- institution_id
- role_id
- permission_id
- effect_type (ALLOW / REVOKE)
- created_at
- updated_at

Purpose:
Tenant-level override of role defaults.

---

## auth_account_permission_overrides

- id
- account_id
- institution_id nullable
- permission_id
- effect_type (ALLOW / REVOKE)
- created_at
- updated_at

Purpose:
Per-user override.

---

## auth_profile_switch_logs

- id
- account_id
- from_profile_id nullable
- to_profile_id
- switched_at

---

## access_audit_logs

- id
- account_id
- profile_id
- institution_id
- action_type
- target_type
- target_id nullable
- permission_code nullable
- result
- reason nullable
- created_at
