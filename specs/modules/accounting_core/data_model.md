# Accounting Core Data Model

## accounting_periods

- id
- institution_id
- period_code
- period_name
- start_date
- end_date
- status (OPEN / SOFT_CLOSED / CLOSED)
- created_at
- updated_at

Purpose:
Financial period control.

---

## account_groups

- id
- institution_id
- group_code
- group_name
- parent_group_id nullable
- group_type (ASSET / LIABILITY / INCOME / EXPENSE / EQUITY)
- created_at
- updated_at

Purpose:
Chart of account grouping.

---

## ledgers

- id
- institution_id
- campus_id nullable
- ledger_code
- ledger_name
- account_group_id
- ledger_type
- integration_source nullable
- is_system_generated
- is_active
- created_at
- updated_at

Purpose:
Leaf accounting ledgers.

Examples:
- Fee Income
- Salary Expense
- Electricity Expense
- Bank Account
- Petty Cash
- Books Inventory
- Hostel Fee Income

---

## vouchers

- id
- institution_id
- campus_id nullable
- voucher_no
- voucher_type (JOURNAL / RECEIPT / PAYMENT / CONTRA / ADJUSTMENT / OPENING)
- voucher_date
- reference_type nullable
- reference_id nullable
- narration
- status (DRAFT / POSTED / REVERSED)
- created_by
- updated_by
- created_at
- updated_at

Purpose:
Voucher header.

---

## voucher_lines

- id
- voucher_id
- ledger_id
- entry_type (DEBIT / CREDIT)
- amount
- narration nullable
- cost_center_id nullable
- created_at
- updated_at

Purpose:
Voucher double-entry lines.

Rule:
Sum(debit) must equal sum(credit) per voucher.

---

## journal_templates

- id
- institution_id
- template_code
- template_name
- source_module
- trigger_event
- template_config_json
- is_active
- created_at
- updated_at

Purpose:
Auto-accounting templates.

Examples:
- fee_collected
- salary_processed
- expense_approved
- store_sale_posted

---

## bank_accounts

- id
- institution_id
- ledger_id
- account_name
- bank_name
- branch_name nullable
- account_number_masked
- ifsc_code nullable
- is_active
- created_at
- updated_at

Purpose:
Bank master mapped to ledger.

---

## bank_reconciliation_sessions

- id
- institution_id
- bank_account_id
- statement_period_start
- statement_period_end
- uploaded_by
- status
- created_at
- updated_at

Purpose:
Reconciliation batch/session.

---

## bank_reconciliation_lines

- id
- reconciliation_session_id
- statement_txn_date
- statement_reference
- statement_description
- statement_amount
- matched_voucher_line_id nullable
- match_status (UNMATCHED / MATCHED / MANUAL_REVIEW)
- created_at
- updated_at

Purpose:
Bank statement lines and matching state.

---

## accounting_documents

- id
- institution_id
- voucher_id nullable
- source_type
- source_id nullable
- file_url
- document_type
- uploaded_by
- created_at
- updated_at

Purpose:
Bills, invoices, proofs, receipts.

---

## cost_centers

- id
- institution_id
- campus_id nullable
- cost_center_code
- cost_center_name
- cost_center_type
- is_active
- created_at
- updated_at

Purpose:
Department / campus / unit-wise analysis.

---

## accounting_audit_logs

- id
- institution_id
- actor_account_id
- actor_profile_id
- action_type
- target_type
- target_id
- old_value_json nullable
- new_value_json nullable
- reason nullable
- created_at

Purpose:
Accounting-grade audit trail.

---

## statutory_deduction_register

- id
- institution_id
- deduction_type
- reference_type
- reference_id
- period_code
- amount
- status
- created_at
- updated_at

Purpose:
TDS / statutory tracking foundation.

---

## ai_accounting_insights

- id
- institution_id
- campus_id nullable
- insight_type
- severity
- title
- summary_text
- explanation_text
- recommended_action
- confidence_score nullable
- generated_at
- created_at
- updated_at

Purpose:
AI-generated accounting and finance insights.