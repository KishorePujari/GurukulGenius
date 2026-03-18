# Exams Module Data Model

## exams

Fields:
- id
- institution_id
- campus_id nullable
- academic_year_id
- exam_code
- exam_name
- exam_type_code
- program_id nullable
- class_id nullable
- start_date nullable
- end_date nullable
- exam_status
- created_at
- updated_at
- created_by
- updated_by

---

## exam_components

Fields:
- id
- institution_id
- exam_id
- component_code
- component_name
- component_type
- max_marks nullable
- pass_marks nullable
- weightage nullable
- grade_only_enabled
- mandatory_flag
- status
- created_at
- updated_at

---

## exam_subject_mappings

Fields:
- id
- institution_id
- exam_id
- subject_id
- exam_component_id
- evaluator_role_code nullable
- marks_entry_mode
- status
- created_at
- updated_at

---

## exam_schedules

Fields:
- id
- institution_id
- exam_id
- subject_id
- exam_component_id nullable
- class_id nullable
- exam_date
- start_time nullable
- end_time nullable
- room_id nullable
- notes nullable
- status
- created_at
- updated_at

---

## marks_entries

Fields:
- id
- institution_id
- exam_id
- exam_component_id
- subject_id
- class_id
- student_id
- marks_obtained nullable
- grade_value nullable
- absent_flag
- marks_status
- entered_by
- entered_at nullable
- submitted_at nullable
- created_at
- updated_at

---

## grading_policies

Fields:
- id
- institution_id
- policy_code
- policy_name
- grading_mode
- percentage_formula_json nullable
- gpa_formula_json nullable
- pass_rule_json nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## grading_policy_ranges

Fields:
- id
- institution_id
- grading_policy_id
- min_value
- max_value
- grade_code
- grade_label
- grade_point nullable
- sort_order
- created_at
- updated_at

---

## exam_results

Fields:
- id
- institution_id
- exam_id
- student_id
- grading_policy_id nullable
- total_marks nullable
- total_obtained nullable
- percentage_value nullable
- overall_grade nullable
- result_status
- published_flag
- published_at nullable
- created_at
- updated_at

---

## exam_result_subject_summaries

Fields:
- id
- institution_id
- exam_result_id
- subject_id
- total_marks nullable
- total_obtained nullable
- percentage_value nullable
- grade_value nullable
- subject_result_status
- created_at
- updated_at

---

## exam_correction_requests

Fields:
- id
- institution_id
- marks_entry_id
- old_marks_value nullable
- requested_marks_value nullable
- old_grade_value nullable
- requested_grade_value nullable
- reason
- review_status
- reviewed_by nullable
- reviewed_at nullable
- review_notes nullable
- created_at
- updated_at
- created_by
- updated_by

---

## exam_publication_logs

Fields:
- id
- institution_id
- exam_id
- publication_scope_json
- published_by
- published_at
- publication_status
- created_at

---

## report_card_generation_jobs

Fields:
- id
- institution_id
- exam_id nullable
- result_scope_json
- template_id nullable
- generation_status
- generated_by
- created_at
- completed_at nullable