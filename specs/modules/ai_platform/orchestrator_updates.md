# AI Orchestrator Updates

This document updates the AI orchestrator to include newly defined engines and cross-module execution rules.

It should be used together with:
- specs/modules/ai_platform/overview.md
- specs/modules/ai_platform/orchestrator.md
- specs/modules/ai_platform/shared_models.md
- engine specs under specs/modules/ai_platform/engines/

---

# 1. Purpose

The orchestrator must now route and combine outputs from:

- reading_level_engine
- academic_risk_engine
- fee_risk_engine
- timetable_optimizer
- remark_generator
- guru_assistant
- compliance_assistant
- finance_insights_engine

This document defines:
- updated routing rules
- cross-engine dependencies
- dashboard consumers
- trigger matrix
- output placement

---

# 2. Updated Engine Registry

## 2.1 reading_level_engine
Primary purpose:
- estimate student reading ability
- support reading recommendations
- support AI tutor difficulty

Primary consumers:
- library
- LMS
- AI tutor
- student profile 360
- dashboards

---

## 2.2 academic_risk_engine
Primary purpose:
- detect students at academic risk

Primary consumers:
- teacher dashboards
- principal dashboard
- student profile 360
- AI insights tab
- Guru

---

## 2.3 fee_risk_engine
Primary purpose:
- predict payment delay / default risk at student/family level

Primary consumers:
- fees module
- finance dashboard
- chairman dashboard
- AI insights tab
- Guru
- reminder strategy

---

## 2.4 timetable_optimizer
Primary purpose:
- generate and optimize timetable
- detect timetable conflicts

Primary consumers:
- academics
- operations
- AI insights tab
- Guru

---

## 2.5 remark_generator
Primary purpose:
- generate academic remarks and summaries

Primary consumers:
- exams
- report cards
- parent-facing progress views
- teacher review flows

---

## 2.6 guru_assistant
Primary purpose:
- conversational interface to data, actions, and AI results

Primary consumers:
- all roles
- dashboard top bar / workspace
- module embedded help and action flows

---

## 2.7 compliance_assistant
Primary purpose:
- detect policy, document, workflow, and safety issues

Primary consumers:
- compliance dashboards
- transport
- HR
- attendance
- visitor/security
- Guru
- AI insights tab

---

## 2.8 finance_insights_engine
Primary purpose:
- analyze institutional finance trends, overspend, anomalies, and revenue at risk

Primary consumers:
- finance dashboard
- chairman dashboard
- AI insights tab
- Guru

---

# 3. Updated Trigger Matrix

## Attendance Update Event
Trigger:
- academic_risk_engine
Optional secondary:
- Guru contextual summaries
- dashboard summary cache refresh

## Exam Result Publish Event
Trigger:
- academic_risk_engine
- remark_generator
Optional:
- student profile AI summary refresh

## Assignment / LMS Progress Event
Trigger:
- academic_risk_engine
Optional:
- learning path refresh
- AI tutor context refresh

## Reading Session / Reading Progress Event
Trigger:
- reading_level_engine
Optional:
- academic_risk_engine enrichment
- library recommendations refresh

## Invoice Creation Event
Trigger:
- fee_risk_engine baseline refresh
Optional:
- finance dashboard summary refresh

## Overdue Fee Event
Trigger:
- fee_risk_engine
- finance_insights_engine where threshold impact exists
Optional:
- reminder strategy refresh
- AI insights feed refresh

## Payment Failure Event
Trigger:
- fee_risk_engine
Optional:
- finance_insights_engine if pattern severity threshold crossed

## Expense Create / Approve Event
Trigger:
- finance_insights_engine
Optional:
- budget overrun checks
- dashboard summary refresh

## Budget Threshold Breach Event
Trigger:
- finance_insights_engine
Optional:
- compliance_assistant if policy says overspend requires attention

## Payroll / HR Document Expiry Event
Trigger:
- compliance_assistant

## Transport Compliance Expiry Event
Trigger:
- compliance_assistant

## Visitor / Security Anomaly Event
Trigger:
- compliance_assistant

## Timetable Generate / Change Request
Trigger:
- timetable_optimizer

## Report Card Generate / Publish Event
Trigger:
- remark_generator if remarks missing or regeneration requested

## Guru Query Event
Trigger:
- guru_assistant
May delegate to:
- any engine based on intent

---

# 4. Cross-Engine Dependencies

## 4.1 Academic Risk + Reading Level
academic_risk_engine may consume reading_level_engine outputs as one signal.

Use case:
- low reading level contributing to language/overall academic risk

## 4.2 Fee Risk + Finance Insights
finance_insights_engine may consume fee_risk_engine outputs to estimate:
- revenue at risk
- likely delayed collections

## 4.3 Compliance + Finance Insights
compliance_assistant may surface operational finance rule issues,
but finance_insights_engine remains responsible for broader financial interpretation.

## 4.4 Guru + All Engines
guru_assistant acts as the conversational aggregation layer.
It should query engines directly or read cached outputs.

---

# 5. Dashboard Consumers

## Chairman Dashboard
Consumes:
- academic_risk_engine summaries
- fee_risk_engine summaries
- finance_insights_engine summaries
- compliance_assistant summaries
- reading intelligence summaries where relevant

## Finance Dashboard
Consumes:
- fee_risk_engine
- finance_insights_engine

## Principal Dashboard
Consumes:
- academic_risk_engine
- timetable_optimizer conflict summaries
- compliance_assistant academic slices

## Teacher Dashboard
Consumes:
- academic_risk_engine
- reading intelligence snippets
- Guru suggestions

## AI Insights Tab
Acts as the centralized display for:
- academic risk
- fee risk
- finance insights
- compliance insights
- timetable conflict insights
- reading growth insights

---

# 6. Cache and Persistence Strategy

The orchestrator should support:

## Real-Time Routing
For:
- Guru queries
- immediate dashboard refreshes
- user-triggered optimization or generation actions

## Cached Summary Routing
For:
- dashboard cards
- chairman / finance dashboard summary views
- repeated queries
- institution/campus summary pages

## Historical Snapshot Routing
For:
- trend analytics
- insight history
- audit/comparison use cases

Recommended pattern:
- engine computes output
- output saved to engine-specific tables or summary cache
- dashboards read from summary/cache where possible
- drilldowns can fetch raw/live detail when needed

---

# 7. Output Placement Rules

Each engine output should define:
- summary placement
- detail placement
- drilldown target
- lifespan/refresh cadence

## Examples

### academic_risk_engine
Summary placement:
- teacher dashboard
- principal dashboard
- AI insights tab

Detail placement:
- student risk list
- student profile 360

### fee_risk_engine
Summary placement:
- finance dashboard
- chairman dashboard
- AI insights tab

Detail placement:
- overdue/high-risk student-family list
- finance follow-up queue

### finance_insights_engine
Summary placement:
- finance dashboard
- chairman dashboard
- AI insights tab

Detail placement:
- finance drilldown
- category/campus anomaly detail

---

# 8. Guru Routing Rules

Guru intent should map to engines where appropriate.

Examples:
- "Show students at academic risk" -> academic_risk_engine
- "Which fees are most likely delayed?" -> fee_risk_engine
- "Why is this month’s expense high?" -> finance_insights_engine
- "Any compliance issues today?" -> compliance_assistant
- "Optimize timetable for Class 8" -> timetable_optimizer
- "Generate remarks for Class 5" -> remark_generator

Guru must:
- respect RBAC
- preserve tenant isolation
- prefer cached summary first when sufficient
- call raw engines when fresh or detailed result is required

---

# 9. Suggested New Orchestrator APIs

These can supplement existing engine-specific APIs.

Base:
`/v1/ai/orchestrator`

## GET /summary
Return combined AI summary for current role/scope.

## GET /dashboard-feed
Return normalized AI cards for dashboard/AI insights tab.

## GET /entity/{entityType}/{entityId}
Return combined AI insights for a specific entity.
Examples:
- student
- campus
- institution

## POST /refresh
Manually request selected engine refresh where permitted.

Request examples:
- refresh academic risk for class
- refresh finance insights for campus
- refresh compliance summary for institution

---

# 10. Suggested Normalized Dashboard Feed Shape

```json
{
  "items": [
    {
      "engine": "finance_insights_engine",
      "insight_type": "EXPENSE_SPIKE",
      "severity": "HIGH",
      "title": "Electricity cost spike",
      "summary": "Electricity expense is 32% above recent average.",
      "recommended_action": "Review billing and usage for affected campus.",
      "drilldown_target": {
        "module": "finance_dashboard",
        "tab": "Expenses"
      }
    }
  ]
}

```
This helps dashboards render multi-engine insights consistently.

# 11. Scheduling Recommendations
Daily Jobs

academic risk refresh

fee risk refresh

compliance scan

finance insight refresh

reading level update where enough new signals exist

Weekly Jobs

trend analysis snapshots

comparative insight refresh

recommendation recalibration

Event-Driven Jobs

as defined in trigger matrix

# 12. Security and Governance

The orchestrator must:

preserve tenant isolation at every routing layer

respect role scope before calling downstream engines

avoid leaking hidden data via combined insight feeds

log cross-engine request history where useful

support explainable summaries only

# 13. Acceptance Criteria

The orchestrator update is complete when:

newly defined engines are included in routing rules

dashboard consumers receive combined summaries correctly

Guru can route to all relevant engines safely

trigger matrix is implemented clearly

cached vs real-time behavior is defined for each major use case

role and tenant scope remain enforced

finance_insights_engine outputs appear in finance and chairman experiences


