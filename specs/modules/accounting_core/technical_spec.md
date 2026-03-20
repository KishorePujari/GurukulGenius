# Accounting Core Technical Spec

## Core Rules

- every posted voucher must balance
- closed periods should be read-only except privileged reopen flow
- auto-accounting must be template-driven
- source-module references must be traceable
- all key actions must be auditable

---

## Integration Pattern

Source modules should not directly write ledgers ad hoc.

Recommended flow:
1. source event generated
2. accounting mapping resolves template
3. voucher created
4. posted or held for review based on rule

---

## Auto Accounting Examples

### Fee Collection
Debit:
- Bank / Cash

Credit:
- Fee Income / Fee Receivable clearing

### Expense Approval / Payment
Debit:
- Expense Ledger

Credit:
- Bank / Cash / Payable

### Payroll Posted
Debit:
- Salary Expense

Credit:
- Salary Payable / Bank / Statutory Payable

### Store Sale / Distribution Billing if monetized
Debit:
- Cash / Receivable

Credit:
- Store Income / Inventory adjustment as designed

---

## AI Integration Points

Accounting Core should call or consume:
- finance_insights_engine
- fee_risk_engine where revenue-at-risk impacts statements
- accounting anomaly detector
- reconciliation suggestion engine

---

## Performance

- precompute statements by period where useful
- use indexed voucher and voucher_line tables
- cache repeated dashboard summaries
- keep drilldowns available from live data

---

## Security

- sensitive finance actions require strong authorization
- voucher reversal must be audited
- period close/open must be heavily controlled
- document access must respect role and sensitivity