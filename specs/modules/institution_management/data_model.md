# Institution Management Data Model

This module uses dedicated domain tables.

---

## institutions

Fields:
- id
- code
- name
- institution_type
- legal_name
- registration_number
- address_line_1
- address_line_2
- city
- state_id
- country_id
- contact_email
- contact_phone
- timezone
- default_language_code
- status
- created_at
- updated_at
- created_by
- updated_by

Notes:
- company-managed onboarding record
- tenant root entity

---

## institution_boards

Purpose:
Map institution to allowed boards.

Fields:
- id
- institution_id
- board_code_value_id
- status

---

## institution_branding

Fields:
- id
- institution_id
- logo_file_key
- short_name
- primary_color
- secondary_color
- custom_domain
- receipt_header_text
- receipt_footer_text
- certificate_header_text
- certificate_footer_text
- status
- created_at
- updated_at

---

## campuses

Fields:
- id
- institution_id
- code
- name
- address_line_1
- address_line_2
- city
- state_id
- country_id
- postal_code
- contact_email
- contact_phone
- principal_user_id nullable
- campus_admin_user_id nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## academic_years

Fields:
- id
- institution_id
- name
- start_date
- end_date
- admission_start_date nullable
- result_publication_start_date nullable
- is_active
- status
- created_at
- updated_at
- created_by
- updated_by

---

## programs

Fields:
- id
- institution_id
- campus_id nullable
- code
- name
- program_type_code_value_id
- board_code_value_id nullable
- duration_value
- duration_unit
- academic_structure_type
- max_intake nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Examples:
- yearly
- semester
- trimester
- batch_based

---

## classes

Fields:
- id
- institution_id
- campus_id
- academic_year_id
- program_id
- class_name
- section_name nullable
- batch_name nullable
- room_id nullable
- capacity nullable
- class_teacher_user_id nullable
- coordinator_user_id nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## institution_settings

Fields:
- id
- institution_id
- key
- value_json
- status
- created_at
- updated_at

Purpose:
Store institution-level config that does not deserve a dedicated table immediately.