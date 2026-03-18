# Students Module Data Model

This module uses dedicated domain tables plus protected sensitive tables.

---

## students

Fields:
- id
- institution_id
- campus_id
- admission_number
- first_name
- middle_name nullable
- last_name nullable
- full_name
- gender
- date_of_birth
- blood_group nullable
- photo_file_key nullable
- admission_date
- board_code_value_id nullable
- student_status
- created_at
- updated_at
- created_by
- updated_by

Notes:
- full_name may be stored for fast search
- student_status examples: ACTIVE, TRANSFERRED, ALUMNI, INACTIVE

---

## student_sensitive_data

Fields:
- id
- institution_id
- student_id
- aadhaar_encrypted nullable
- pan_encrypted nullable
- address_line_1 nullable
- address_line_2 nullable
- city nullable
- state_id nullable
- country_id nullable
- postal_code nullable
- primary_mobile_encrypted nullable
- secondary_mobile_encrypted nullable
- email_encrypted nullable
- created_at
- updated_at
- created_by
- updated_by

Notes:
- sensitive values encrypted at rest
- access audited

---

## student_academic_profiles

Fields:
- id
- institution_id
- campus_id
- student_id
- academic_year_id
- program_id
- class_id
- roll_number nullable
- section_name nullable
- batch_name nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Current and historical academic mappings by year.

---

## student_parent_guardians

Fields:
- id
- institution_id
- student_id
- linked_user_id nullable
- relation_type_code_value_id
- full_name
- mobile_encrypted nullable
- email_encrypted nullable
- occupation nullable
- is_primary_guardian
- is_billing_contact
- is_emergency_contact
- is_pickup_authorized
- status
- created_at
- updated_at
- created_by
- updated_by

---

## student_health_records

Fields:
- id
- institution_id
- student_id
- allergies nullable
- chronic_conditions nullable
- medications nullable
- immunization_summary nullable
- emergency_notes nullable
- physician_contact nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## student_behavior_records

Fields:
- id
- institution_id
- campus_id
- student_id
- category_code_value_id
- note_text
- severity_code_value_id nullable
- follow_up_date nullable
- action_taken nullable
- entered_by
- status
- created_at
- updated_at

---

## student_documents

Fields:
- id
- institution_id
- student_id
- document_type_code_value_id
- file_key
- file_name
- verification_status
- verified_by nullable
- verified_at nullable
- remarks nullable
- created_at
- updated_at
- created_by
- updated_by

---

## student_lifecycle_history

Fields:
- id
- institution_id
- student_id
- event_type
- old_status nullable
- new_status
- old_academic_profile_id nullable
- new_academic_profile_id nullable
- event_date
- reason nullable
- actor_user_id
- created_at

Examples:
- ADMISSION_CREATED
- PROMOTED
- TRANSFERRED
- TC_GENERATED
- ALUMNI_CONVERTED

---

## student_import_jobs

Fields:
- id
- institution_id
- uploaded_by
- source_file_key
- total_rows
- success_rows
- failed_rows
- status
- created_at
- completed_at nullable