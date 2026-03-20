# Accounting Core UI Behavior

## Design Intent

Accounting UI must serve two audiences:
- accountants/auditors who need rigor
- school leadership who need clarity

So pages should support:
- data-dense detail views
- simplified executive summaries
- drilldowns from summary to voucher level

---

## UI Rules

- statements should be clean and printable
- ledger/voucher tables need strong filters
- debit and credit columns must be visually clear
- missing document and exception states must stand out
- period status should be obvious
- AI insights should appear as explainable cards, not black-box warnings

---

## Key UX Elements

- sticky totals in statements
- expandable group rows
- voucher drawer/detail page
- document preview
- reconciliation split view:
  - statement lines
  - system entries
  - AI suggestions

---

## AI UX

For AI cards show:
- title
- severity
- short explanation
- why it matters
- recommended action
- drilldown link

Examples:
- "Electricity expense spike"
- "Multiple suspicious petty cash entries"
- "Likely unmatched bank batch"
- "Projected cash shortfall next month"