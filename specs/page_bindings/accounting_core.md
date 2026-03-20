# Accounting Core Module — Page Bindings

## Capability
ACCOUNTING_CORE

---

## Page: Accounting Dashboard

route: /accounting

view_feature: accounting.view

navigation:
- group: Finance
- label: Accounting

actions:
- open_trial_balance → accounting.statement.view → show
- open_balance_sheet → accounting.statement.view → show
- open_reconciliation → accounting.reconciliation.manage → hide
- open_ai_insights → accounting.ai.view → hide

roles:
- CHAIRMAN_FOUNDER → partial
- SUPER_ADMIN → full
- FINANCE → full
- AUDITOR → partial
- CAMPUS_ADMIN → partial if policy allows
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show accounting summary"
- "What anomalies are present?"
- "Show unreconciled items"

---

## Page: Chart of Accounts

route: /accounting/chart-of-accounts

view_feature: accounting.manage

navigation:
- group: Finance
- label: Chart of Accounts

actions:
- add_group → accounting.manage → hide
- add_ledger → accounting.manage → hide
- edit_ledger → accounting.manage → hide
- deactivate_ledger → accounting.manage → hide

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → view
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show fee income ledgers"
- "How is chart of accounts structured?"

---

## Page: Voucher List

route: /accounting/vouchers

view_feature: accounting.view

navigation:
- group: Finance
- label: Vouchers

actions:
- create_voucher → accounting.voucher.create → hide
- post_voucher → accounting.voucher.post → hide
- reverse_voucher → accounting.voucher.reverse → hide
- attach_document → accounting.manage → hide

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → partial
- CHAIRMAN_FOUNDER → summary only if allowed
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Show journal entries today"
- "Which vouchers are unposted?"
- "Show reversed vouchers"

---

## Page: Voucher Detail

route: /accounting/vouchers/:id

view_feature: accounting.view

actions:
- edit_voucher → accounting.manage → hide
- post_voucher → accounting.voucher.post → hide
- reverse_voucher → accounting.voucher.reverse → hide
- attach_document → accounting.manage → hide

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → view
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true

guru:
- "Explain this voucher"
- "Why was this voucher flagged?"

---

## Page: Auto Accounting Rules

route: /accounting/auto-rules

view_feature: accounting.manage

navigation:
- group: Settings
- label: Auto Accounting Rules
- type: settings

actions:
- create_rule → accounting.manage → hide
- edit_rule → accounting.manage → hide
- simulate_rule → accounting.manage → hide

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → view
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show fee posting rule"
- "How does payroll auto-accounting work?"

---

## Page: Trial Balance

route: /accounting/trial-balance

view_feature: accounting.statement.view

navigation:
- group: Finance
- label: Trial Balance

actions:
- export_statement → accounting.statement.export → hide
- drilldown_ledger → accounting.statement.view → show

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → full
- CHAIRMAN_FOUNDER → partial
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show trial balance"
- "Which ledgers are unbalanced?"

---

## Page: Profit & Loss

route: /accounting/profit-loss

view_feature: accounting.statement.view

navigation:
- group: Finance
- label: Profit & Loss

actions:
- export_statement → accounting.statement.export → hide
- compare_periods → accounting.statement.view → show

roles:
- CHAIRMAN_FOUNDER → full
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → full
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show profit and loss"
- "Why is income lower this month?"

---

## Page: Balance Sheet

route: /accounting/balance-sheet

view_feature: accounting.statement.view

navigation:
- group: Finance
- label: Balance Sheet

actions:
- export_statement → accounting.statement.export → hide
- compare_periods → accounting.statement.view → show

roles:
- CHAIRMAN_FOUNDER → full
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → full
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show balance sheet"
- "What changed in liabilities?"

---

## Page: Bank Reconciliation

route: /accounting/reconciliation

view_feature: accounting.reconciliation.manage

navigation:
- group: Finance
- label: Bank Reconciliation

actions:
- create_session → accounting.reconciliation.manage → hide
- import_statement → accounting.reconciliation.manage → hide
- match_line → accounting.reconciliation.manage → hide
- accept_ai_match → accounting.reconciliation.manage → hide

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → view
- others → none

demo:
- visible: true
- interactive: partial
- write_blocked: true
- message_on_write: "Demo mode: reconciliation changes are not saved."

guru:
- "Show unreconciled items"
- "Suggest likely matches"
- "Why is reconciliation blocked?"

---

## Page: Receipts & Payments

route: /accounting/receipts-payments

view_feature: accounting.statement.view

navigation:
- group: Finance
- label: Receipts & Payments

actions:
- export_statement → accounting.statement.export → hide

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → full
- CHAIRMAN_FOUNDER → partial
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show receipts and payments"
- "What are the major payment heads?"

---

## Page: Audit & Exceptions

route: /accounting/audit

view_feature: accounting.audit.view

navigation:
- group: Reports
- label: Accounting Audit

actions:
- export_audit → accounting.statement.export → hide
- open_exception → accounting.audit.view → show

roles:
- FINANCE → full
- SUPER_ADMIN → full
- AUDITOR → full
- CHAIRMAN_FOUNDER → partial
- others → none

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show accounting anomalies"
- "Which entries are suspicious?"
- "How audit-ready are we?"