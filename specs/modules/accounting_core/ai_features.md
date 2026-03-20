# Accounting Core AI Features

This document defines AI features specifically needed in the Accounting Core module.

These AI features are intended to help:
- finance teams
- school management
- auditors
- founders / chairman

---

# 1. Accounting Anomaly Detection

Detect:
- unusual voucher sizes
- duplicate-looking vouchers
- sudden category spikes
- repeated petty cash patterns
- suspicious reverse/repost behavior

Examples:
- electricity cost 35% above rolling average
- unusually high manual journal volume this week
- repeated round-number petty cash entries

Output:
- severity
- explanation
- affected ledgers/vouchers
- recommended review action

---

# 2. Reconciliation Suggestion Engine

Purpose:
Suggest likely matches between bank statement lines and internal voucher lines.

Signals:
- amount
- date proximity
- reference similarity
- narration similarity
- batch patterns

UI:
- "Likely match"
- confidence %
- accept / reject / manual review

---

# 3. Cash Flow Projection

Purpose:
Estimate short-term cash pressure.

Signals:
- recent fee inflow
- overdue receivables
- recurring expenses
- payroll due dates
- hostel/transport/store inflows if applicable

Output examples:
- "Likely cash pressure in next 14 days"
- "Next month's recurring outflows exceed expected collections"

---

# 4. Revenue Recognition / Collection Risk Insight

Purpose:
Surface risk in expected income.

Signals:
- fee_risk_engine
- overdue buckets
- collection trend
- historical seasonality

Output examples:
- "₹4.2L of expected fee income appears at risk this month"
- "Collection pace is below normal mid-month trend"

---

# 5. Audit Readiness Assistant

Purpose:
Help finance/admin teams prepare for audit.

Checks:
- vouchers missing documents
- unreconciled bank items
- reversed vouchers
- edited closed-period attempts
- incomplete statutory entries

Output:
- audit readiness score
- missing items list
- recommended corrective actions

---

# 6. Misclassification Detection

Purpose:
Identify likely wrong ledger/category usage.

Examples:
- internet bill posted under miscellaneous
- transport fuel posted under repairs
- hostel collection posted under general fees

Output:
- suspected misclassification
- likely correct ledger
- confidence score
- review suggestion

---

# 7. Narrative / Voucher Description Assistant

Purpose:
Improve narration quality in journals/vouchers.

Examples:
- generate clearer narration from source reference
- standardize posting remarks
- suggest better audit-friendly explanations

---

# 8. AI Surfaces

These AI features should appear in:

- accounting dashboard
- finance dashboard
- chairman dashboard
- reconciliation screen
- audit & exceptions screen
- Guru responses

---

# 9. Suggested AI APIs

Base:
`/v1/accounting/ai`

- GET /summary
- GET /anomalies
- GET /reconciliation-suggestions
- GET /cash-flow-projection
- GET /audit-readiness
- GET /misclassification-suggestions