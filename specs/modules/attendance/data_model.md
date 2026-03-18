# Attendance Module Data Model

## attendance_policies
Fields:
- id
- institution_id
- campus_id nullable
- code
- name
- attendance_mode
- allowed_statuses_json
- attendance_source_json
- late_threshold_minutes nullable
- auto_absent_enabled
- edit_lock_hours nullable
- leave_auto_apply
- mobile_view_mode
- status
- created_at
- updated_at
- created_by
- updated_by

## attendance_policy_assignments
Fields:
- id
- institution_id
- campus_id nullable
- academic_year_id nullable
- program_id nullable
- class_id nullable
- section_name nullable
- attendance_policy_id
- effective_from
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

## attendance_sessions
Fields:
- id
- institution_id
- campus_id
- academic_year_id
- program_id
- class_id
- section_name nullable
- attendance_date
- period_no nullable
- session_label nullable
- attendance_mode
- status
- marked_by
- submitted_at nullable
- created_at
- updated_at

## attendance_session_entries
Fields:
- id
- institution_id
- attendance_session_id
- student_id
- attendance_status_code
- remarks nullable
- is_leave_backed
- created_at
- updated_at
- created_by
- updated_by

## attendance_correction_requests
Fields:
- id
- institution_id
- campus_id
- attendance_session_entry_id
- student_id
- old_status_code
- requested_status_code
- reason
- request_status
- reviewed_by nullable
- reviewed_at nullable
- review_notes nullable
- created_at
- updated_at
- created_by
- updated_by

## attendance_leave_requests
Fields:
- id
- institution_id
- campus_id
- student_id
- from_date
- to_date
- reason
- attachment_file_key nullable
- request_status
- reviewed_by nullable
- reviewed_at nullable
- review_notes nullable
- created_at
- updated_at
- created_by
- updated_by

## attendance_compliance_summary
Fields:
- id
- institution_id
- campus_id
- date_key
- academic_year_id
- program_id nullable
- class_id nullable
- teacher_user_id nullable
- expected_sessions
- marked_sessions
- pending_sessions
- created_at
- updated_at

## attendance_audit_logs
Fields:
- id
- institution_id
- entity_type
- entity_id
- action_type
- old_value_json
- new_value_json
- actor_user_id
- reason nullable
- created_at