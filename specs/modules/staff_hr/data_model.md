# Staff HR Module Data Model

## staff

Fields:
- id
- institution_id
- campus_id
- employee_code
- first_name
- middle_name nullable
- last_name nullable
- full_name
- gender
- date_of_birth
- photo_file_key nullable
- employment_status
- created_at
- updated_at
- created_by
- updated_by

---

## staff_sensitive_data

Fields:
- id
- institution_id
- staff_id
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
- bank_account_encrypted nullable
- ifsc_encrypted nullable
- created_at
- updated_at
- created_by
- updated_by

---

## staff_employment_profiles

Fields:
- id
- institution_id
- campus_id
- staff_id
- department_code_value_id
- designation_code_value_id
- employment_type_code_value_id
- staff_category_code_value_id
- joining_date
- reporting_manager_user_id nullable
- is_teaching_staff
- status
- created_at
- updated_at
- created_by
- updated_by

---

## staff_documents

Fields:
- id
- institution_id
- staff_id
- document_type_code_value_id
- file_key
- file_name
- verification_status
- expiry_date nullable
- verified_by nullable
- verified_at nullable
- remarks nullable
- created_at
- updated_at
- created_by
- updated_by

---

## staff_vacancies

Fields:
- id
- institution_id
- campus_id nullable
- department_code_value_id
- designation_code_value_id
- vacancy_title
- vacancy_count
- vacancy_status
- opened_at
- closed_at nullable
- created_at
- updated_at
- created_by
- updated_by

---

## staff_interviews

Fields:
- id
- institution_id
- vacancy_id
- candidate_name
- candidate_email nullable
- candidate_mobile nullable
- interview_round
- interview_date
- feedback_notes nullable
- selection_status
- created_at
- updated_at
- created_by
- updated_by

---

## staff_leave_requests

Fields:
- id
- institution_id
- campus_id
- staff_id
- leave_type_code_value_id
- from_date
- to_date
- reason
- request_status
- reviewed_by nullable
- reviewed_at nullable
- review_notes nullable
- created_at
- updated_at
- created_by
- updated_by

---

## payroll_policies

Fields:
- id
- institution_id
- code
- name
- payroll_frequency
- default_tax_regime
- statutory_defaults_json
- component_rules_json
- proof_window_json nullable
- publish_rules_json nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Institution-level payroll configuration.

---

## payroll_components

Fields:
- id
- institution_id
- payroll_policy_id
- component_type_code
- component_name
- formula_mode
- default_value nullable
- is_taxable
- is_statutory
- sort_order
- status
- created_at
- updated_at

---

## staff_payroll_profiles

Fields:
- id
- institution_id
- staff_id
- payroll_policy_id
- payroll_enabled
- salary_structure_json
- bank_account_reference nullable
- salary_hold_flag
- override_notes nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Resolved staff payroll profile.

---

## staff_payroll_overrides

Fields:
- id
- institution_id
- staff_id
- component_key
- override_type
- old_value_json
- new_value_json
- effective_from
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Track individual payroll overrides.

---

## payroll_runs

Fields:
- id
- institution_id
- payroll_month
- payroll_year
- payroll_policy_id nullable
- run_status
- processed_by
- processed_at nullable
- published_at nullable
- created_at
- updated_at

---

## payroll_run_items

Fields:
- id
- institution_id
- payroll_run_id
- staff_id
- gross_amount
- deduction_amount
- net_amount
- tax_amount
- statutory_amount
- run_item_status
- created_at
- updated_at

---

## staff_tax_profiles

Fields:
- id
- institution_id
- staff_id
- financial_year
- selected_tax_regime
- declaration_json nullable
- tax_profile_status
- locked_at nullable
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Staff tax model and declaration per FY.

---

## staff_tax_proofs

Fields:
- id
- institution_id
- staff_id
- financial_year
- proof_type
- declared_amount nullable
- submitted_amount nullable
- verified_amount nullable
- file_key nullable
- proof_status
- reviewed_by nullable
- reviewed_at nullable
- review_notes nullable
- created_at
- updated_at

---

## appraisal_cycles

Fields:
- id
- institution_id
- cycle_code
- cycle_name
- review_period_start
- review_period_end
- appraisal_status
- created_at
- updated_at
- created_by
- updated_by

---

## appraisal_reviews

Fields:
- id
- institution_id
- appraisal_cycle_id
- staff_id
- self_review_json nullable
- manager_review_json nullable
- final_review_json nullable
- final_rating nullable
- increment_recommendation_json nullable
- promotion_recommendation_json nullable
- review_status
- created_at
- updated_at

---

## staff_advances_loans

Fields:
- id
- institution_id
- staff_id
- request_type
- principal_amount
- repayment_schedule_json
- approval_status
- approved_by nullable
- approved_at nullable
- balance_amount
- created_at
- updated_at

---

## staff_status_history

Fields:
- id
- institution_id
- staff_id
- event_type
- old_status nullable
- new_status
- reason nullable
- actor_user_id
- event_date
- created_at