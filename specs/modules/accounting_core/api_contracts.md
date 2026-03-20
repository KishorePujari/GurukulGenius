# Accounting Core API Contracts

Base:
`/v1/accounting`

## Dashboard
- GET /dashboard

---

## Chart of Accounts
- GET /account-groups
- POST /account-groups
- GET /ledgers
- POST /ledgers
- PUT /ledgers/{id}
- PATCH /ledgers/{id}/status

---

## Vouchers
- GET /vouchers
- POST /vouchers
- GET /vouchers/{id}
- PUT /vouchers/{id}
- POST /vouchers/{id}/post
- POST /vouchers/{id}/reverse

---

## Auto Accounting Rules
- GET /journal-templates
- POST /journal-templates
- PUT /journal-templates/{id}
- POST /journal-templates/{id}/simulate

---

## Trial Balance / Statements
- GET /trial-balance
- GET /profit-loss
- GET /balance-sheet
- GET /cash-book
- GET /bank-book
- GET /receipts-payments

---

## Bank Reconciliation
- GET /bank-accounts
- POST /bank-accounts
- GET /reconciliation/sessions
- POST /reconciliation/sessions
- POST /reconciliation/sessions/{id}/import
- POST /reconciliation/lines/{id}/match
- POST /reconciliation/lines/{id}/unmatch

---

## Documents
- GET /documents
- POST /documents
- GET /vouchers/{id}/documents

---

## Period Close
- GET /periods
- POST /periods
- POST /periods/{id}/soft-close
- POST /periods/{id}/close
- POST /periods/{id}/reopen

---

## AI Insights
- GET /ai-insights
- GET /ai-insights/summary