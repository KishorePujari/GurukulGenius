# Phase 5: operating books

Settings > Finance > Expenses & Ledgers. Requires FEES_MANAGEMENT and
fees.books.view. Institution-wide roles only, as merchants span campuses.
Super admins get view, manage and approve; chairman/founder gets view by default.
Use two distinct accounts for submission and approval, not profiles of one account.

Bearer POST /v1/fees/books/{schools,read,create,review,pay,fund,budget}.
Except schools, provide institutionId, campusId and month (YYYY-MM, IST).
Null campus is read-only and includes institution-level settlement activity.
Read accepts page (zero based, 40 rows plus lookahead) and bill category filter.
All amounts are positive integer paise. Writes are serialized per institution.

- create: day, vendor, bill, purpose, category, amount. Vendor name identifies the
  supplier; use a consistent name and no private bank details.
- review: id, decision (Approved or Rejected), reason. Final decision.
- pay: id, day, method, reference, amount. Partial payments allowed up to approved
  balance. Select bill month, then enter actual payment date. Records only.
- fund: day, method (Bank or Cash), reference, amount. Each campus has a float.
  Outgoing petty cash must not cause a negative balance on any later day.
- budget: category and amount replace monthly target; overages warn, not block.

Migration 110: expense_bills, expense_transfers, expense_budgets, operating_journal.
Each source contributes one debit/credit pair. Review the ledger by posting month.
Vendor totals are cumulative through month end; float is current. Budgets compare
approved bills by bill date, not payment date. Approval may change earlier results.
Phase 4 reconciliation remains a separate receipt and settlement snapshot.

Management P&L uses fee receipts including applied credits less cancellations and
refunds, approved expenses and imported gateway costs including reported tax.
Migration 111 posts published payroll automatically. Never duplicate it as a bill.
See ../accounting_core/automation.md for schedules, documents and closing controls.
No automated disbursement or statutory filing.
Print from Profit & loss. Smoke tests: scripts/check-fee-payments.ts (rollback),
scripts/check-books-ui.cjs (mock Chrome), tests/books.test.ts.
