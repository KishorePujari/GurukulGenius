# Digital Notice Board Data Model

## notices

- id
- institution_id
- campus_id nullable
- notice_code
- title
- content_text
- content_html nullable
- notice_type
- priority_level (LOW / NORMAL / HIGH / URGENT)
- publish_at
- expire_at nullable
- is_published
- is_pinned
- requires_acknowledgement
- created_by
- updated_by
- created_at
- updated_at

---

## notice_audience

- id
- notice_id
- audience_type (ALL / ROLE / CLASS / SECTION / USER)
- role_code nullable
- class_id nullable
- section_id nullable
- user_id nullable
- created_at

---

## notice_attachments

- id
- notice_id
- file_url
- file_type
- file_name
- created_at

---

## notice_delivery_log

- id
- notice_id
- user_id
- delivery_channel (APP / PUSH / EMAIL / SMS / WHATSAPP / DISPLAY)
- delivery_status (SENT / FAILED / PENDING)
- delivered_at
- created_at

---

## notice_read_log

- id
- notice_id
- user_id
- read_at
- created_at

---

## notice_acknowledgements

- id
- notice_id
- user_id
- acknowledged_at
- created_at

---

## notice_display_config

- id
- institution_id
- campus_id nullable
- screen_code
- screen_name
- rotation_interval_seconds
- is_active
- created_at
- updated_at

---

## notice_ai_metadata

- id
- notice_id
- generated_by_ai
- translated_languages_json
- ai_summary_text nullable
- ai_tags_json nullable
- created_at
- updated_at