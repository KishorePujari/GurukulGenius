# Fees Module Screens

Institution selector behavior (all institution-scoped fee screens):
- if user has one accessible institution, auto-select and hide institution selector
- if user has multiple accessible institutions, show institution selector

## Screen 1: fees_dashboard.html

Purpose:
Finance and dues summary.

Widgets:
- total billed
- total collected
- outstanding amount
- overdue invoices
- collection trend
- discount approvals pending
- failed online payments
- reminder queue status

Access:
- chairman/founder
- super admin
- campus admin
- fee collector (limited)
- finance roles

---

## Screen 2: fee_plans.html

Purpose:
Manage fee plans and component structures.

Functions:
- create/edit fee plan
- map fee components
- define billing cycle
- configure late fee
- configure family billing behavior
- set effective date range

Fields:
- fee plan code
- name
- institution/campus scope
- academic year
- program/course/class applicability
- billing cycle type
- active status

Subsections:
- fee components
- due schedule rules
- late fee rules
- concession defaults

---

## Screen 3: fee_invoices.html

Purpose:
View generated invoices.

Columns:
- invoice number
- student / family
- class/program
- due date
- total amount
- paid amount
- outstanding amount
- status
- campus

Actions:
- view invoice
- collect payment
- download invoice
- apply adjustment
- send reminder

Filters:
- academic year
- campus
- class/program
- due status
- overdue only
- invoice status
- payment mode

---

## Screen 4: fee_invoice_detail.html

Purpose:
Detailed invoice view.

Sections:
- student/family summary
- fee components
- discount/concession lines
- late fee lines
- payment history
- adjustment history
- reminder history

Actions:
- collect payment
- add adjustment
- generate receipt
- resend reminder

---

## Screen 5: fee_collection.html

Purpose:
Manual collection workflow.

Functions:
- search student/family
- view dues
- collect by invoice or lump sum
- choose payment mode
- allocate amount
- generate receipt

Fields:
- student/family
- invoice selection
- payment amount
- payment mode
- transaction reference
- received date
- notes

Actions:
- save collection
- print/download receipt
- send payment confirmation

---

## Screen 6: fee_discounts_concessions.html

Purpose:
Manage discount and concession requests/reviews.

Functions:
- request discount
- approve/reject discount
- apply scholarship/concession
- view audit trail

Fields:
- student
- invoice/plan reference
- requested amount/percentage
- reason
- approver notes
- status

---

## Screen 7: fee_reminders.html

Purpose:
Manage fee reminders and escalation.

Functions:
- list due reminders
- send manual reminder
- view scheduled reminders
- configure escalation stages if permitted
- track delivery status

---

## Screen 8: fee_online_payments.html

Purpose:
Review online payment intents and statuses.

Functions:
- payment attempt list
- success/failure review
- transaction reference review
- retry / reconciliation support

---

## Screen 9: fee_reconciliation.html

Purpose:
Reconcile payments with gateway or bank records.

Functions:
- import or sync transaction references
- match invoices and payment records
- mark mismatches
- resolve failed/pending entries
- maintain reconciliation logs

---

## Screen 10: fee_parent.html

Purpose:
Parent fee portal.

Functions:
- ward-wise dues
- family dues summary
- pay now
- invoice history
- receipt downloads
- reminder history
- payment status timeline

---

## Screen 11: fee_reports.html

Purpose:
Reports and exports.

Reports:
- due report
- collection report
- overdue report
- concession report
- payment mode summary
- family billing summary
- reconciliation report
- campus/program/class summary
