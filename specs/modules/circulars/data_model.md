# Circulars Data Model

## circulars

- id
- institution_id
- campus_id nullable
- title
- circular_code
- content_text
- content_html nullable
- circular_type
- priority_level
- issue_date
- due_date nullable
- requires_acknowledgement
- response_required
- response_mode
- payment_required
- payment_reference_type nullable
- payment_reference_id nullable
- status
- created_by
- created_at
- updated_at

Purpose:
Main circular record.

---

## circular_audience

- id
- circular_id
- audience_type
- role_code nullable
- class_id nullable
- section_id nullable
- user_id nullable
- created_at

Purpose:
Target audience resolution.

---

## circular_attachments

- id
- circular_id
- file_url
- file_type
- file_name
- created_at

Purpose:
Attachment support.

---

## circular_response_options

- id
- circular_id
- option_code
- option_label
- sort_order
- is_active
- created_at

Purpose:
Used for SINGLE_SELECT, MULTI_SELECT, POLL-style choices.

---

## circular_delivery_log

- id
- circular_id
- user_id
- channel
- delivery_status
- delivered_at
- created_at

Purpose:
Delivery audit.

---

## circular_read_log

- id
- circular_id
- user_id
- read_at
- created_at

Purpose:
Read tracking.

---

## circular_acknowledgements

- id
- circular_id
- user_id
- acknowledged_at
- ip_address nullable
- device_info nullable
- created_at

Purpose:
Immutable acknowledgement log.

---

## circular_responses

- id
- circular_id
- user_id
- response_mode
- yes_no_value nullable
- selected_option_id nullable
- free_text_value nullable
- quantity_value nullable
- consent_value nullable
- submitted_at
- updated_at nullable

Purpose:
Stores structured response by recipient.

---

## circular_multi_select_responses

- id
- circular_response_id
- option_id
- created_at

Purpose:
Multi-select answer storage.

---

## circular_compliance_status

- id
- circular_id
- user_id
- delivery_status
- read_status
- acknowledgement_status
- response_status
- due_status
- last_reminder_at nullable
- updated_at

Purpose:
Fast compliance tracking.

---

## circular_audit_logs

- id
- circular_id
- action
- actor_id
- old_value_json nullable
- new_value_json nullable
- timestamp

Purpose:
Audit trail for creation, updates, publish, reminder actions.

---

## circular_ai_metadata

- id
- circular_id
- generated_by_ai
- ai_summary_text nullable
- ai_tags_json nullable
- ai_priority_suggestion nullable
- translated_languages_json nullable
- created_at
- updated_at

Purpose:
AI-related metadata.

---

## circular_payment_links

- id
- circular_id
- user_id
- linked_charge_type
- linked_charge_id
- created_at

Purpose:
Optional future linkage to fee/store/payment records for paid registrations.