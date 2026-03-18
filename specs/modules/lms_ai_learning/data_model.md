# LMS and AI Learning Data Model

## lms_content_items

Fields:
- id
- institution_id
- campus_id nullable
- content_type
- title
- description nullable
- subject_id nullable
- program_id nullable
- class_id nullable
- topic_code nullable
- difficulty_level nullable
- source_type
- source_reference nullable
- file_key nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Stores lessons, videos, worksheets, readings, and life-skills content.

---

## lms_assignments

Fields:
- id
- institution_id
- campus_id nullable
- title
- description nullable
- subject_id nullable
- class_id nullable
- topic_code nullable
- due_date nullable
- assignment_type
- max_score nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## lms_assignment_submissions

Fields:
- id
- institution_id
- assignment_id
- student_id
- submission_file_key nullable
- submission_text nullable
- score nullable
- feedback_text nullable
- submission_status
- submitted_at nullable
- reviewed_at nullable
- reviewed_by nullable
- created_at
- updated_at

---

## lms_assessments

Fields:
- id
- institution_id
- title
- assessment_type
- subject_id nullable
- class_id nullable
- topic_code nullable
- difficulty_level nullable
- total_marks nullable
- is_diagnostic
- status
- created_at
- updated_at
- created_by
- updated_by

---

## lms_assessment_questions

Fields:
- id
- institution_id
- assessment_id
- question_type
- question_text
- options_json nullable
- answer_key_json nullable
- marks nullable
- sort_order
- created_at
- updated_at

---

## lms_assessment_attempts

Fields:
- id
- institution_id
- assessment_id
- student_id
- score nullable
- max_score nullable
- evaluation_status
- started_at nullable
- submitted_at nullable
- created_at
- updated_at

---

## student_learning_profiles

Fields:
- id
- institution_id
- student_id
- subject_id
- current_level
- confidence_score nullable
- strengths_json nullable
- weak_areas_json nullable
- recent_signals_json nullable
- profile_status
- last_recomputed_at nullable
- created_at
- updated_at

Purpose:
Subject-level AI learning profile.

---

## student_skill_mastery

Fields:
- id
- institution_id
- student_id
- subject_id
- skill_code
- topic_code nullable
- mastery_level
- accuracy_score nullable
- speed_score nullable
- last_assessed_at nullable
- created_at
- updated_at

Purpose:
Fine-grained mastery by skill/topic.

---

## learning_paths

Fields:
- id
- institution_id
- student_id
- subject_id
- path_name
- path_source
- current_stage
- path_status
- generated_at
- updated_at

---

## learning_path_nodes

Fields:
- id
- institution_id
- learning_path_id
- sequence_no
- node_type
- content_item_id nullable
- assessment_id nullable
- skill_code nullable
- topic_code nullable
- target_level nullable
- completion_status
- created_at
- updated_at

---

## ai_tutor_sessions

Fields:
- id
- institution_id
- student_id
- subject_id nullable
- topic_code nullable
- session_status
- started_at
- ended_at nullable
- created_at
- updated_at

---

## ai_tutor_events

Fields:
- id
- institution_id
- ai_tutor_session_id
- event_type
- prompt_text nullable
- response_text nullable
- metadata_json nullable
- created_at

Purpose:
Audit and improve AI tutoring interactions.

---

## vocabulary_bank

Fields:
- id
- institution_id nullable
- source_reference nullable
- grade_band nullable
- subject_id nullable
- word
- meaning_text
- synonyms_json nullable
- antonyms_json nullable
- usage_examples_json nullable
- difficulty_level nullable
- status
- created_at
- updated_at

---

## student_vocabulary_progress

Fields:
- id
- institution_id
- student_id
- vocabulary_bank_id
- mastery_status
- first_seen_at nullable
- last_practiced_at nullable
- success_rate nullable
- created_at
- updated_at

---

## reading_materials

Fields:
- id
- institution_id
- title
- source_reference nullable
- grade_band nullable
- subject_id nullable
- file_key nullable
- status
- created_at
- updated_at

---

## reading_progress

Fields:
- id
- institution_id
- student_id
- reading_material_id
- progress_percent
- comprehension_score nullable
- reading_level_estimate nullable
- updated_at

---

## life_skills_modules

Fields:
- id
- institution_id nullable
- skill_category
- title
- description nullable
- grade_band
- module_status
- created_at
- updated_at

---

## life_skills_progress

Fields:
- id
- institution_id
- student_id
- life_skills_module_id
- completion_status
- score nullable
- reflection_text nullable
- updated_at