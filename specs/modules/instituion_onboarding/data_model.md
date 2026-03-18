# Institution Onboarding Data Model

## onboarding_templates

Fields:
- id
- template_code
- template_name
- institution_type
- board_model nullable
- description nullable
- template_scope
- template_config_json
- active_status
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Stores reusable onboarding blueprints.

---

## onboarding_template_modules

Fields:
- id
- onboarding_template_id
- module_code
- is_enabled_by_default
- sort_order
- created_at
- updated_at

Purpose:
Defines modules included in a template.

---

## onboarding_template_seed_packs

Fields:
- id
- onboarding_template_id
- seed_pack_code
- sort_order
- active_status
- created_at
- updated_at

Purpose:
Maps seed packs to templates.

---

## onboarding_jobs

Fields:
- id
- job_code
- institution_name
- institution_type
- template_id nullable
- onboarding_mode
- input_snapshot_json
- initiated_by
- job_status
- started_at
- completed_at nullable
- readiness_score nullable
- created_at
- updated_at

Purpose:
Tracks each onboarding execution.

---

## onboarding_job_steps

Fields:
- id
- onboarding_job_id
- step_code
- step_name
- execution_order
- step_status
- started_at nullable
- completed_at nullable
- error_message nullable
- created_at
- updated_at

Purpose:
Tracks step-by-step execution state.

---

## onboarding_job_outputs

Fields:
- id
- onboarding_job_id
- output_type
- output_reference_json
- created_at
- updated_at

Purpose:
Stores created record references and result outputs.

---

## onboarding_drafts

Fields:
- id
- draft_name
- draft_payload_json
- created_by
- status
- created_at
- updated_at

Purpose:
Stores incomplete onboarding input drafts.

---

## onboarding_readiness_items

Fields:
- id
- onboarding_job_id
- item_code
- item_name
- item_status
- severity
- suggested_action nullable
- target_screen nullable
- created_at
- updated_at

Purpose:
Stores post-provision readiness checklist items.

---

## onboarding_seed_logs

Fields:
- id
- onboarding_job_id
- seed_pack_code
- target_entity
- target_reference_id nullable
- seed_status
- log_message nullable
- created_at
- updated_at

Purpose:
Tracks seeding actions for audit and debugging.