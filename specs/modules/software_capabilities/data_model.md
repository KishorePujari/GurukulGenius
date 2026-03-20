# Software Capabilities Data Model

## software_capabilities

- id
- capability_code
- capability_name
- description
- module_code
- category_code
- owner_scope
- default_status
- is_core_capability
- is_globally_enabled
- feature_generation_mode
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Master registry of platform capabilities.

Implementation mapping:
- current physical catalog table is `product_capabilities`.
- logical contract name remains `software_capabilities`.

---

## software_capability_features

- id
- capability_id
- feature_code
- feature_name
- description
- feature_type
- is_default_generated
- created_at
- updated_at

Purpose:
Feature definitions under each capability.

---

## software_capability_dependencies

- id
- capability_id
- depends_on_capability_id
- dependency_type
- rule_note
- created_at
- updated_at

Purpose:
Tracks capability dependencies.

Examples:
- LMS depends on ACADEMICS
- TRANSPORT depends on STUDENTS

---

## tenant_capabilities

- id
- institution_id
- capability_id
- is_enabled
- enabled_by
- disabled_by nullable
- reason nullable
- created_at
- updated_at

Purpose:
Tenant-level capability override state.

Implementation mapping:
- current physical storage is institution-scope rows in `feature_flags`.
- logical contract name remains `tenant_capabilities`.

---

## tenant_capability_notes

- id
- tenant_capability_id
- note_type
- note_text
- created_at
- created_by

Purpose:
Optional explanation or support notes for override changes.

---

## software_capability_audit_logs

- id
- actor_account_id
- actor_profile_id nullable
- institution_id nullable
- action_type
- capability_code
- feature_code nullable
- old_value_json nullable
- new_value_json nullable
- reason nullable
- created_at

Purpose:
Audit log of capability and override changes.

---

## software_capability_plan_mappings

- id
- plan_code
- capability_id
- default_enabled
- created_at
- updated_at

Purpose:
Future product plan mapping.
Optional for early stage, but schema can exist.

---

## software_capability_effective_cache

- id
- institution_id
- capability_code
- is_effectively_enabled
- computed_at

Purpose:
Optional cache to improve repeated capability checks.

---

## Existing Core Tables Used by Foundation

- `product_capabilities`
- `feature_flags`
- `capability_permission_map`
- `rbac_role_permissions`
- `rbac_institution_role_permissions`
- `auth_account_permission_overrides`

These tables together implement:
- software capability enable/disable
- institution override
- role baseline permissions
- institution role overrides
- user grant/revoke overrides
