# Communication Module Data Model

## communication_threads
Fields:
- id
- institution_id
- thread_type
- subject nullable
- priority_code nullable
- created_by
- status
- created_at
- updated_at

Purpose:
Stores top-level conversation or communication grouping.

---

## communication_messages
Fields:
- id
- institution_id
- communication_thread_id
- sender_profile_id
- body_text
- template_id nullable
- metadata_json nullable
- created_at
- updated_at

Purpose:
Stores message content within threads.

---

## communication_thread_participants
Fields:
- id
- institution_id
- communication_thread_id
- recipient_profile_id
- participant_role_code nullable
- is_muted
- status
- created_at
- updated_at

Purpose:
Defines thread participants.

---

## communication_inbox
Fields:
- id
- institution_id
- recipient_profile_id
- communication_thread_id nullable
- notification_type
- title
- body_preview
- deep_link nullable
- read_at nullable
- acknowledged_at nullable
- inbox_status
- created_at
- updated_at

Purpose:
Recipient inbox state.

---

## notification_templates
Fields:
- id
- institution_id nullable
- template_code
- template_name
- channel_code
- language_code
- subject_text nullable
- body_template
- variable_schema_json nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Stores platform/institution templates.

---

## notification_device_tokens
Fields:
- id
- institution_id
- profile_id
- device_type
- device_token
- token_status
- created_at
- updated_at

Purpose:
Stores push registration.

---

## notification_delivery_queue
Fields:
- id
- institution_id
- recipient_profile_id
- template_id nullable
- channel_code
- payload_reference_json
- delivery_status
- retry_count
- next_attempt_at nullable
- last_error nullable
- created_at
- updated_at

Purpose:
Asynchronous dispatch queue.

---

## notification_delivery_logs
Fields:
- id
- institution_id
- notification_delivery_queue_id
- channel_code
- delivery_status
- provider_reference nullable
- error_message nullable
- delivered_at nullable
- created_at

Purpose:
Delivery audit and reporting.

---

## notification_reminder_rules
Fields:
- id
- institution_id
- campus_id nullable
- rule_type
- target_role_codes_json
- explicit_profile_ids_json nullable
- trigger_time
- minutes_before nullable
- recurrence_json nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Stores reminder automation.

---

## recipient_preferences
Fields:
- id
- institution_id
- profile_id
- allowed_channels_json
- preferred_channel_order_json
- dnd_start nullable
- dnd_end nullable
- preference_status
- created_at
- updated_at

Purpose:
Stores configurable recipient preference state.

---

## circular_acknowledgements
Fields:
- id
- institution_id
- communication_inbox_id
- recipient_profile_id
- acknowledgement_status
- acknowledged_at nullable
- response_note nullable
- created_at
- updated_at

Purpose:
Tracks acknowledgement state for circulars.

---

## sos_alerts
Fields:
- id
- institution_id
- campus_id nullable
- student_id nullable
- raised_by
- sos_type
- priority_code
- sos_status
- acknowledged_by nullable
- acknowledged_at nullable
- closed_by nullable
- closed_at nullable
- notes nullable
- created_at
- updated_at

Purpose:
Urgent communication lifecycle.