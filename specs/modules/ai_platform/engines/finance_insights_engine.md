# Finance Insights Engine

The Finance Insights Engine is an AI engine that analyzes institutional finance patterns and generates executive financial insights.

It is different from the Fee Risk Engine.

- Fee Risk Engine predicts payment delay/default risk for students/families.
- Finance Insights Engine analyzes broader institutional financial health.

This engine helps:

- chairman/founder
- super admin
- finance/accounts
- campus leadership

make better decisions using explainable finance insights.

---

# 1. Purpose

The engine identifies meaningful finance patterns such as:

- expense spikes
- falling collection trends
- low net surplus / loss
- budget overruns
- campus-wise profitability differences
- category overspend
- overdue concentration
- recurring spend anomalies

Goal:

analyze → explain → recommend

---

# 2. Inputs

## Income Signals
- fee collection
- transport income if applicable
- hostel income if applicable
- other income categories
- monthly/quarterly trends

## Expense Signals
- rent
- power
- water
- internet
- snacks
- stationery
- maintenance
- fuel
- subscriptions
- petty cash
- vendor spend
- all configured expense categories

## Budget Signals
- budget by category
- budget by campus
- actual vs budget variance

## Receivable Signals
- overdue amount
- aging buckets
- campus-wise overdue
- student/family segment concentration
- fee risk engine outputs

## Historical Patterns
- previous months
- previous years where available
- seasonal patterns

---

# 3. Core Insight Types

The engine should support at least these insight types:

## 3.1 Expense Spike Insight
Example:
Electricity expense increased 28% this month compared to 3-month average.

## 3.2 Budget Overrun Insight
Example:
Snacks expense exceeded budget by 18%.

## 3.3 Collection Slowdown Insight
Example:
Fee collection pace is lower than expected for this point in the month.

## 3.4 Revenue at Risk Insight
Example:
₹3.1L likely delayed based on overdue + fee risk signals.

## 3.5 Campus Profitability Insight
Example:
Campus B has significantly lower net margin than Campus A.

## 3.6 Category Concentration Insight
Example:
Maintenance and transport fuel make up 42% of current month expenses.

## 3.7 Recurring Cost Growth Insight
Example:
Internet and software subscriptions have grown steadily for 4 months.

## 3.8 Unusual Transaction Pattern Insight
Example:
Petty cash expenses are unusually frequent this week.

---

# 4. Output Model

```json
{
  "insight_type": "",
  "severity": "LOW | MEDIUM | HIGH",
  "title": "",
  "summary": "",
  "explanation": "",
  "impact_value": "",
  "recommended_action": "",
  "confidence": 0.0,
  "generated_at": ""
}
```
# 5. Severity Rules

LOW

Informational trend or minor deviation

MEDIUM

Needs review soon

HIGH

Needs immediate leadership or finance attention

Examples:

high-severity loss trend

large budget overrun

large overdue concentration

sharp unexpected expense spike

# 6. Example Insights

Example 1

type: EXPENSE_SPIKE

severity: HIGH

title: Electricity cost spike

summary: Electricity expense is 32% above the recent monthly average.

explanation: Current month amount is ₹84,000 vs trailing 3-month average of ₹63,500.

recommended_action: Review usage, tariff change, or billing issue for affected campus.

Example 2

type: REVENUE_AT_RISK

severity: HIGH

title: Fee collection risk growing

summary: ₹2.7L of expected collection is likely to be delayed.

explanation: High-risk families and growing overdue aging contributed most.

recommended_action: Trigger targeted reminders and call follow-up for top-risk accounts.

Example 3

type: CAMPUS_MARGIN_ALERT

severity: MEDIUM

title: Campus profitability below peer campuses

summary: Campus C net margin is materially below network average.

explanation: Higher snacks, maintenance, and lower collection efficiency are contributing factors.

recommended_action: Review category-wise spend and collection discipline at campus level.

# 7. Data Sources

fees module

expense management module

finance analytics module

fee risk engine

dashboard summary cache

budget data

campus data
# 8. Triggers
Scheduled

daily summary refresh

weekly trend analysis

month-end financial analysis

Event-driven

large expense entered

budget threshold breached

major overdue change

month close / report generation

User-triggered

refresh finance insights

chairman dashboard open

finance dashboard drilldown

# 9. Recommended Actions

The engine may recommend:

review category spend

review vendor bills

trigger reminder campaign

enable stricter approval flow

increase budget oversight

compare with prior period

audit petty cash usage

review campus-level finance health

Recommended actions must be:

explainable

actionable

role-appropriate

# 10. API Interface

Base:
/v1/ai/finance-insights

GET /summary

Return top finance insights for current scope.

GET /institution/{institutionId}

Return institution-level insights.

GET /campus/{campusId}

Return campus-level insights.

GET /trend

Return trend-oriented insight set.

GET /category

Return category-wise insights.

# 11. Data Model
finance_insights

Fields:

id

institution_id

campus_id nullable

insight_type

severity

title

summary_text

explanation_text

impact_value nullable

recommended_action nullable

confidence_score nullable

insight_status

generated_at

created_at

updated_at

Purpose:
Stores generated finance insights.

finance_insight_factors

Fields:

id

finance_insight_id

factor_type

factor_label

factor_value

impact_score nullable

created_at

updated_at

Purpose:
Stores explainability factors behind each insight.

finance_insight_history

Fields:

id

institution_id

campus_id nullable

insight_type

severity

period_key

snapshot_json

generated_at

Purpose:
Stores historical insight snapshots for trend analysis.

# 12. UI Usage
Chairman Dashboard

finance insight summary card

expense anomaly cards

revenue at risk card

campus margin comparison card

Finance Dashboard

top anomalies

over-budget categories

trend warnings

campus comparison

Guru

Examples:

Show finance risks

Which categories overspent this month?

Which campus is least profitable?

# 13. Performance Considerations

use aggregated finance views or summary tables

avoid deep real-time recalculation on every dashboard load

compute high-value insights in background jobs

cache institution and campus summaries

support monthly and rolling period comparisons

# 14. Security & Access

only authorized leadership/finance roles can view detailed insights

campus leaders may see campus-scoped insights only

parent/student roles must not see these insights

strict tenant isolation required

# 15. Acceptance Criteria

The engine is complete when:

finance insights are generated from real fee + expense data

explanations are meaningful and traceable

high-severity issues surface correctly

dashboard cards render accurate insight summaries

APIs return role-scoped data correctly

campus/institution filtering works

RBAC and tenant isolation are enforced
