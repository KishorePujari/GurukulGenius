# Students Module Data Model

This module uses normalized student tables with sensitive-data segregation.

---

## Core student domain tables

- `students`
- `student_government_ids`
- `student_social_details`
- `student_contacts`
- `student_parents`
- `student_guardians`
- `student_academic_details`
- `student_transport`
- `student_health`
- `student_hostel`
- `student_scholarship`
- `student_documents`
- `student_behaviour`
- `student_consent_logs`
- `student_sensitive_access_audit`

---

## Planned lifecycle/import tables

- `student_lifecycle_history`
- `student_import_jobs`
- `student_import_job_rows` (recommended)

---

## Student Field Policy Tables (new spec)

### student_field_policy_software
Software-level default field policy.

Fields:
- id
- field_key (unique)
- visible
- required
- editable
- default_value_json
- validation_rule_json
- is_active
- created_by
- updated_by
- created_at
- updated_at

### student_field_policy_institution
Institution-level overrides.

Fields:
- id
- institution_id
- field_key
- visible_override nullable
- required_override nullable
- editable_override nullable
- default_value_override_json nullable
- validation_rule_override_json nullable
- is_active
- created_by
- updated_by
- created_at
- updated_at
- unique (institution_id, field_key)

### student_field_policy_board
Board-specific overrides (highest precedence).

Fields:
- id
- institution_id
- board_id
- field_key
- visible_override nullable
- required_override nullable
- editable_override nullable
- default_value_override_json nullable
- validation_rule_override_json nullable
- is_active
- created_by
- updated_by
- created_at
- updated_at
- unique (institution_id, board_id, field_key)

### student_field_policy_audit
Audit trail for policy changes.

Fields:
- id
- scope_type (SOFTWARE / INSTITUTION / BOARD)
- scope_ref_id nullable
- field_key
- old_value_json
- new_value_json
- changed_by
- changed_at

---

## Effective policy resolution

Order of precedence:
1. software defaults
2. institution overrides
3. board overrides

Null override means "inherit previous layer".

## Campus transfer access (MVP-12G)

Migration 214 uses auth_profiles.retired_by_transfer to distinguish transfer
retirement from administrative deactivation. sync_transfer_family runs for
approved moves only, scoped by institution and transfer ID. Family access
changes are audited without contact details.
