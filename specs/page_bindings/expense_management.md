# Expense Management Module — Page Bindings

## Capability
EXPENSES

---

## Page: Expense Dashboard

route: /expenses

view_feature: expenses.view

navigation:
- group: Finance
- label: Expenses

actions:
- add_expense → expenses.create → hide
- view_summary → expenses.view → show

---

## Page: Add Expense

route: /expenses/new

view_feature: expenses.create

actions:
- submit → expenses.create → show

roles:
- ADMIN → full
- FINANCE → full

---

## Page: Expense List

route: /expenses/list

view_feature: expenses.view

actions:
- approve → expenses.approve → hide
- reject → expenses.approve → hide

roles:
- ADMIN → full
- FINANCE → full
- PRINCIPAL → partial

---

## Page: Expense Categories

route: /expenses/categories

view_feature: expenses.settings

navigation:
- group: Settings
- label: Expense Categories

---

## Page: Expense Reports

route: /expenses/reports

view_feature: expenses.report

navigation:
- group: Reports
- label: Expense Reports

guru:
- "Show highest expenses"
- "Where are we overspending?"