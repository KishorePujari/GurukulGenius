# Finance Analytics Module — Page Bindings

## Capability
FINANCE_ANALYTICS

---

## Page: Finance Overview

route: /finance

view_feature: finance.view

navigation:
- group: Finance
- label: Finance Overview

actions:
- view_profit_loss → finance.view → show
- view_cash_flow → finance.view → show

roles:
- CHAIRMAN → full
- SUPER_ADMIN → full
- FINANCE → full
- PRINCIPAL → partial

---

## Page: Profit & Loss

route: /finance/pnl

view_feature: finance.view

navigation:
- group: Finance
- label: Profit & Loss

actions:
- export → finance.export → hide

guru:
- "Show profit this month"
- "Compare with last month"

---

## Page: Balance Sheet

route: /finance/balance-sheet

view_feature: finance.view

navigation:
- group: Finance
- label: Balance Sheet

---

## Page: Cash Flow

route: /finance/cash-flow

view_feature: finance.view

navigation:
- group: Finance
- label: Cash Flow

---

## Page: Financial Reports

route: /finance/reports

view_feature: finance.report

navigation:
- group: Reports
- label: Financial Reports

actions:
- export → finance.export → hide

guru:
- "Show income vs expense"
- "Which campus is profitable?"