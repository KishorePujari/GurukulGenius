# Library Module Data Model

## library_catalog_items

Fields:
- id
- institution_id
- campus_id nullable
- isbn nullable
- title
- subtitle nullable
- author_name nullable
- publisher_name nullable
- edition nullable
- language_code_value_id nullable
- category_code_value_id nullable
- subject_id nullable
- grade_band nullable
- format_type
- description nullable
- tags_json nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## library_book_copies

Fields:
- id
- institution_id
- catalog_item_id
- copy_code
- barcode_value nullable
- rfid_tag nullable
- location_label nullable
- shelf_label nullable
- condition_status
- copy_status
- created_at
- updated_at
- created_by
- updated_by

---

## library_issues

Fields:
- id
- institution_id
- catalog_item_id
- book_copy_id
- borrower_type
- borrower_student_id nullable
- borrower_staff_id nullable
- issue_date
- due_date
- return_date nullable
- renewal_count
- issue_status
- issued_by
- returned_by nullable
- created_at
- updated_at

---

## library_reservations

Fields:
- id
- institution_id
- catalog_item_id
- borrower_type
- borrower_student_id nullable
- borrower_staff_id nullable
- reservation_date
- queue_position nullable
- reservation_status
- expiry_date nullable
- notified_at nullable
- created_at
- updated_at

---

## library_fine_policies

Fields:
- id
- institution_id
- borrower_type
- grace_days
- fine_per_day
- max_issue_count
- loan_duration_days
- renewal_limit
- policy_status
- created_at
- updated_at
- created_by
- updated_by

---

## library_fines

Fields:
- id
- institution_id
- library_issue_id
- borrower_type
- borrower_student_id nullable
- borrower_staff_id nullable
- calculated_amount
- waived_amount nullable
- paid_amount nullable
- fine_status
- created_at
- updated_at

---

## library_digital_resources

Fields:
- id
- institution_id
- catalog_item_id nullable
- title
- resource_type
- file_key nullable
- external_url nullable
- visibility_scope_json nullable
- access_status
- created_at
- updated_at
- created_by
- updated_by

---

## library_reading_progress

Fields:
- id
- institution_id
- student_id
- catalog_item_id nullable
- digital_resource_id nullable
- pages_read nullable
- progress_percent nullable
- started_at nullable
- completed_at nullable
- reading_status
- updated_at

---

## library_recommendations

Fields:
- id
- institution_id
- student_id
- catalog_item_id nullable
- digital_resource_id nullable
- recommendation_reason nullable
- recommendation_status
- created_at
- updated_at

---

## library_audit_logs

Fields:
- id
- institution_id
- entity_type
- entity_id
- action_type
- old_value_json nullable
- new_value_json nullable
- actor_user_id
- reason nullable
- created_at