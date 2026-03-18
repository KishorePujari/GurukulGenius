# Finance Dashboard

This document defines the dedicated Finance Dashboard experience for Gurukul Genius.

The Finance Dashboard is the operational and analytical finance control center for:

- chairman/founder
- super admin
- finance/accounts team
- campus admin with finance access

It should unify:

- fee collection visibility
- overdue tracking
- expense visibility
- profit & loss
- budget vs actual
- fee risk insights
- finance insights engine outputs
- reconciliation and exception queues

This dashboard should provide both:
- daily operational visibility
- strategic financial understanding

---

# 1. Purpose

The Finance Dashboard should answer:

- How much have we collected?
- How much is still due?
- Where is money being spent?
- Are we profitable?
- Which campuses are doing better or worse?
- Which students/families are at fee risk?
- Which expense categories are overspending?
- What requires finance action today?

---

# 2. Position in Navigation

Recommended access:

- Dashboard → Finance
- role sidebar: Finance
- finance-related drilldowns from Overview / Chairman dashboard
- Guru responses may open finance dashboard widgets or drilldowns

---

# 3. Users and Intent

## Chairman / Founder
Needs:
- overall financial health
- P&L visibility
- revenue at risk
- campus comparison
- spend anomalies

## Super Admin
Needs:
- institutional control
- fee and expense trends
- pending approvals
- reconciliation issues

## Accounts / Finance Staff
Needs:
- collections
- invoices
- receivables aging
- reconciliation queue
- expense approvals
- budget tracking

## Campus Admin
Needs:
- campus-level fee collection
- campus expenses
- overdue students/families
- finance exceptions

---

# 4. Finance Dashboard Tabs

## 4.1 Summary
## 4.2 Collections
## 4.3 Receivables
## 4.4 Expenses
## 4.5 Profit & Loss
## 4.6 Budgets
## 4.7 Reconciliation
## 4.8 AI Finance Insights

These tabs may be shown in full or reduced form depending on role.

---

# 5. Summary Tab

Purpose:
High-level finance health snapshot.

## Recommended KPI Cards
- Total Billed (current period)
- Total Collected
- Outstanding Amount
- Overdue Amount
- Total Expenses
- Net Profit / Loss
- Revenue at Risk
- Budget Variance

## Recommended Visuals
- income vs expense trend
- collection trend vs target
- campus comparison
- expense category donut
- receivables aging chart

## Recommended Decision Panels
- top overdue segments
- finance insights feed
- approval queue summary
- failed payment summary

---

# 6. Collections Tab

Purpose:
Monitor current collection performance.

## Recommended KPI Cards
- collections today
- collections this month
- online payment success rate
- manual collections pending posting
- discounts pending approval

## Recommended Widgets
- collection trend by day/week/month
- payment mode split
- class/program-wise collection table
- campus-wise collection comparison
- fee collector productivity view (optional)

## Drilldowns
- invoice list
- receipts
- payment attempts
- pending discounts

---

# 7. Receivables Tab

Purpose:
Track dues and overdue risks.

## Recommended KPI Cards
- total outstanding
- overdue amount
- average days overdue
- high-risk accounts count
- families with multiple dues
- overdue by campus

## Recommended Widgets
- aging buckets:
  - 0–30
  - 31–60
  - 61–90
  - 90+
- class/program overdue ranking
- family billing overdue summary
- fee risk AI card
- reminder performance panel

## Drilldowns
- overdue invoice list
- high-risk families/students
- reminder history
- escalated accounts

---

# 8. Expenses Tab

Purpose:
Track institutional spend.

## Recommended KPI Cards
- expenses this month
- recurring expenses due
- petty cash usage
- budget overrun categories count
- pending expense approvals

## Recommended Widgets
- category-wise expense bar chart
- campus-wise expense comparison
- recurring vs one-time split
- top vendors by spend
- unusual expense card
- petty cash anomaly card

## Drilldowns
- expense entries
- vendor spend detail
- category detail
- recurring expense list

---

# 9. Profit & Loss Tab

Purpose:
Show true business outcome.

## Recommended KPI Cards
- total income
- total expenses
- net profit/loss
- margin %
- previous period comparison

## Recommended Widgets
- monthly income vs expense
- campus-wise P&L comparison
- income source split
- expense category split
- trend of surplus/deficit
- variance against previous period

## Drilldowns
- income sources
- expense breakdown
- campus P&L
- period detail

---

# 10. Budgets Tab

Purpose:
Track planned vs actual spending.

## Recommended KPI Cards
- total budget
- actual spend
- variance amount
- variance %
- categories over budget
- campuses over budget

## Recommended Widgets
- category budget vs actual chart
- campus budget vs actual comparison
- upcoming likely overruns
- budget warning feed
- expense forecast card (future AI enhancement)

## Drilldowns
- category-wise budget detail
- budget entry detail
- overrun history

---

# 11. Reconciliation Tab

Purpose:
Track posting and payment alignment issues.

## Recommended KPI Cards
- unreconciled payments
- failed online payments
- mismatched entries
- reconciliation pending count

## Recommended Widgets
- pending reconciliation queue
- payment callback mismatch list
- bank/gateway reference issues
- finance action panel

## Drilldowns
- payment intent detail
- reconciliation record detail
- exception history

---

# 12. AI Finance Insights Tab

Purpose:
Dedicated AI-led financial interpretation.

This tab should consume:
- fee risk engine
- finance insights engine

## Recommended KPI Cards
- revenue at risk
- overspending categories count
- high-severity finance insights
- least profitable campus
- unusual expense spikes count

## Recommended Widgets
- finance insights feed
- fee risk distribution
- budget warning AI summary
- collection slowdown insight
- recurring cost growth insight
- campus profitability insight

Each AI widget should include:
- title
- severity
- short summary
- explanation
- recommended action
- drilldown target

---

# 13. Filters

Recommended finance filters:
- institution
- campus
- academic year
- month / quarter / year
- class/program
- category
- payment mode
- date range

Rules:
- preserve filters across drilldown where possible
- role-scope filters must be enforced

---

# 14. Quick Actions

Depending on role, show:
- Collect Fee
- View Overdue
- Approve Discount
- Add Expense
- Approve Expense
- Open Reconciliation
- Export Finance Report
- Ask Guru about finance

Quick actions should appear above fold for finance-heavy roles.

---

# 15. Smart Highlights Bar

Recommended examples:
- ₹3.1L overdue fees
- Snacks expense exceeded budget by 18%
- 14 failed online payment attempts
- Campus B margin below target
- 9 high-risk fee accounts

Each highlight should be clickable.

---

# 16. Empty-State Guidance

Examples:
- No expenses recorded this month. Add an expense or import recurring bills.
- No overdue invoices in selected period.
- P&L data unavailable until income or expense exists in selected scope.
- No budget configured for selected categories.

---

# 17. UI/UX Rules

- green for positive financial performance
- red for loss, severe overdue, or critical anomalies
- orange for warnings and over-budget items
- finance cards should be crisp and uncluttered
- charts should avoid excessive legend clutter
- summary numbers must be highly readable
- drilldown tables should prioritize actionability

---

# 18. Data Sources

The Finance Dashboard should aggregate data from:
- fees module
- expense management
- finance analytics / P&L
- budget data
- fee risk engine
- finance insights engine
- notification/reminder history
- reconciliation records

---

# 19. Access Rules

Visible to:
- CHAIRMAN_FOUNDER
- SUPER_ADMIN
- FINANCE / ACCOUNTS
- CAMPUS_ADMIN with finance access
- PRINCIPAL only if explicitly allowed for selected summary slices

Not visible to:
- teacher
- parent
- student
- unrelated operational roles

---

# 20. Success Criteria

The Finance Dashboard succeeds when:

- finance users can understand institution cash health quickly
- overdue and risk are immediately visible
- expenses are not hidden behind separate modules only
- P&L is clear and actionable
- AI insights help prioritize action
- drilldowns lead to useful underlying data
- role-based access is enforced correctly