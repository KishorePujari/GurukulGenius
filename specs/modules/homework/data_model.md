# Homework Data Model

## homework

- id
- institution_id
- campus_id
- class_id
- section_id
- subject_id
- title
- description
- homework_type
- difficulty_level
- estimated_time_minutes
- max_marks nullable
- assigned_by
- assigned_at
- due_date
- allow_resubmission
- status
- created_at
- updated_at

---

## homework_attachments

- id
- homework_id
- file_url
- file_type
- created_at

---

## homework_submissions

- id
- homework_id
- student_id
- submission_type
- file_url nullable
- text_answer nullable
- submitted_at
- is_late
- attempt_number
- status

---

## homework_evaluations

- id
- submission_id
- evaluated_by
- marks_obtained
- feedback_text
- feedback_audio_url nullable
- evaluated_at

---

## homework_read_log

- id
- homework_id
- user_id
- read_at

---

## homework_reminders

- id
- homework_id
- reminder_type (BEFORE / AFTER)
- scheduled_at
- status

---

## homework_ai_metadata

- id
- homework_id
- ai_generated
- difficulty_auto_assigned
- ai_tags_json
- created_at