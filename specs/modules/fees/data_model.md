# Fees Module Data Model

## fee_plans

Fields:
- id
- institution_id
- campus_id nullable
- academic_year_id nullable
- code
- name
- billing_cycle_type
- applies_to_scope_json
- family_billing_enabled
- status
- created_at
- updated_at
- created_by
- updated_by

---

## fee_plan_components

Fields:
- id
- institution_id
- fee_plan_id
- fee_category_code_value_id
- component_name
- amount
- tax_rule_json nullable
- sort_order
- status
- created_at
- updated_at
- created_by
- updated_by

---

## fee_plan_schedule_rules

Fields:
- id
- institution_id
- fee_plan_id
- schedule_name
- due_date_rule_json
- late_fee_rule_json nullable
- effective_from nullable
- effective_to nullable
- status
- created_at
- updated_at

---

## fee_invoices

Fields:
- id
- institution_id
- campus_id
- academic_year_id
- student_id nullable
- family_billing_group_id nullable
- invoice_number
- fee_plan_id nullable
- invoice_date
- due_date
- total_amount
- discount_amount
- late_fee_amount
- paid_amount
- outstanding_amount
- invoice_status
- created_at
- updated_at
- created_by
- updated_by

---

## fee_invoice_lines

Fields:
- id
- institution_id
- fee_invoice_id
- fee_category_code_value_id
- line_label
- base_amount
- discount_amount
- tax_amount
- late_fee_amount
- net_amount
- sort_order
- created_at
- updated_at

---

## fee_collections

Fields:
- id
- institution_id
- campus_id
- collection_number
- student_id nullable
- family_billing_group_id nullable
- collected_amount
- payment_mode_code_value_id
- transaction_reference nullable
- received_date
- collected_by
- notes nullable
- collection_status
- created_at
- updated_at

---

## fee_collection_allocations

Fields:
- id
- institution_id
- fee_collection_id
- fee_invoice_id
- allocated_amount
- created_at
- updated_at

---

## fee_discounts_concessions

Fields:
- id
- institution_id
- student_id
- fee_invoice_id nullable
- fee_plan_id nullable
- request_type
- amount_or_percent
- reason
- approval_status
- reviewed_by nullable
- reviewed_at nullable
- review_notes nullable
- created_at
- updated_at
- created_by
- updated_by

---

## fee_payment_intents

Fields:
- id
- institution_id
- student_id nullable
- family_billing_group_id nullable
- fee_invoice_id nullable
- gateway_name
- gateway_reference nullable
- requested_amount
- intent_status
- created_at
- updated_at

---

## fee_reconciliation_logs

Fields:
- id
- institution_id
- external_reference
- gateway_name
- matched_fee_collection_id nullable
- matched_fee_invoice_id nullable
- reconciliation_status
- notes nullable
- created_at
- updated_at
- reconciled_by nullable

---

## fee_reminder_logs

Fields:
- id
- institution_id
- fee_invoice_id
- reminder_type
- channel
- notification_queue_id nullable
- sent_status
- sent_at nullable
- created_at