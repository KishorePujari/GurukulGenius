# Chairman Dashboard

This document defines the Chairman / Founder dashboard experience for Gurukul Genius.

The Chairman dashboard is the highest-level executive control center.

It is designed to answer:

- How is the institution performing?
- Where are the risks?
- Where is money going?
- Which campuses or units need attention?
- What actions should leadership take now?

This dashboard must feel strategic, calm, visual, and highly actionable.

---

# 1. Purpose

The Chairman dashboard should provide:

- institution-wide visibility
- campus-wise comparison
- financial health
- academic health
- workforce health
- transport and safety health
- AI-generated insights
- top risks and exceptions

It should not be cluttered with low-level operational controls.

---

# 2. Default Position in Navigation

This dashboard should be:

- default landing dashboard for `CHAIRMAN_FOUNDER`
- accessible from:
  - Dashboard → Overview
  - Dashboard → Finance
  - Dashboard → Academics
  - Dashboard → Workforce
  - Dashboard → Operations
  - Dashboard → Transport
  - Dashboard → AI Insights

---

# 3. Executive Principles

The dashboard must:

- summarize first
- explain next
- drill down only when needed
- highlight exceptions early
- show trends, not just totals
- surface AI recommendations
- compare campuses and periods

---

# 4. Top Layout

## Row 1: Smart Highlights Bar

Show a compact, high-priority summary strip with clickable chips.

Examples:
- 5 students at high academic risk
- ₹2.4L overdue fees
- 2 high-severity compliance issues
- 1 campus with attendance below target
- 3 drivers with expiring documents

Each chip must drill down.

---

## Row 2: Executive KPI Cards

Recommended cards:
- Total Students
- Total Staff
- Attendance Today %
- Fee Collection This Month
- Total Expenses This Month
- Net Profit / Loss
- Compliance Score
- Active High-Severity Alerts

Each card should support drilldown.

---

## Row 3: Core Strategic Visuals

Recommended visuals:
- Income vs Expense trend
- Campus comparison chart
- Attendance trend
- Academic performance trend
- Risk summary distribution

---

## Row 4: Decision Panels

Recommended panels:
- Top Risks
- AI Recommendations
- Campus Ranking
- Pending Leadership Decisions
- Operational Exceptions

---

# 5. Tabs

## 5.1 Overview Tab

Purpose:
A snapshot of total institution health.

Widgets:
- total students
- total staff
- attendance %
- collection vs expense
- net profit/loss
- compliance score
- AI risk summary
- campus comparison

---

## 5.2 Finance Tab

Purpose:
Show business and cost health.

Widgets:
- total income
- total expenses
- net profit/loss
- overdue receivables
- category-wise expense breakdown
- campus-wise profit comparison
- monthly finance trend
- fee risk AI card
- unusual expense spike card

---

## 5.3 Academics Tab

Purpose:
Show academic performance and institutional learning quality.

Widgets:
- exam performance trend
- low-performing sections
- top-performing sections
- syllabus completion %
- homework completion %
- academic risk student count
- reading engagement trend
- LMS usage

---

## 5.4 Workforce Tab

Purpose:
Show staff and HR health.

Widgets:
- active staff count
- teaching vs non-teaching split
- leave pending
- payroll processed / pending
- tax proof pending
- appraisal progress
- staff document expiry
- overloaded-teacher AI insight

---

## 5.5 Operations Tab

Purpose:
Show non-academic institutional execution.

Widgets:
- visitor volume
- pending approvals
- unresolved tickets
- asset/maintenance alerts
- petty cash summary
- campus operational exceptions

---

## 5.6 Transport Tab

Purpose:
Show fleet and student transport safety.

Widgets:
- active vehicles
- trips in progress
- delayed routes
- live fleet map
- transport incidents
- compliance expiries
- route utilization summary

---

## 5.7 Communication Tab

Purpose:
Show messaging, alerts, and institutional outreach.

Widgets:
- notification delivery rate
- unread critical items
- circular acknowledgement %
- broadcasts this week
- failed notifications
- SOS event summary

---

## 5.8 AI Insights Tab

Purpose:
Central AI decision layer.

Widgets:
- academic risk summary
- fee risk summary
- compliance summary
- reading intelligence summary
- finance insight summary
- intervention recommendations
- cross-module anomaly feed

---

# 6. Drilldown Rules

The Chairman dashboard should drill down to:

- campus level
- class/program level
- category level
- exception list
- summary report
- institution settings where relevant

But not directly into noisy low-level workflows unless intentionally selected.

Examples:
- click Net Profit/Loss -> P&L detail
- click Overdue Fees -> overdue students/families
- click Low Attendance Campus -> campus attendance dashboard
- click Tax Proof Pending -> HR detail list

---

# 7. AI Cards Required

The following AI cards are strongly recommended:

- Academic Risk Summary
- Fee Risk Summary
- Finance Insight Summary
- Compliance Assistant Summary
- Reading Growth Summary
- Overloaded Teacher Warning
- Revenue at Risk

Each AI card must include:
- insight title
- short summary
- severity/priority
- explanation
- recommended action
- drilldown target

---

# 8. Financial Section Details

The Chairman dashboard must show true business health.

## Finance KPIs
- total fee income
- total other income
- total expense
- net result
- overdue amount
- at-risk revenue
- budget vs actual deviation

## Finance Charts
- income vs expense trend
- expense by category
- profit by campus
- receivables aging
- unusual expense spike trend

---

# 9. Executive UX Rules

- use premium layout
- reduce clutter
- top metrics must be obvious
- critical anomalies must rise visually
- charts must be simple and readable
- drilldowns must preserve filters
- all data must respect campus/institution scope as allowed

---

# 10. Recommended Data Sources

- students
- attendance
- exams
- LMS
- library/reading
- fees
- expenses
- payroll summary
- transport
- communication
- AI engines

---

# 11. Access Rules

Visible to:
- CHAIRMAN_FOUNDER
- optionally COMPANY_CEO in cross-institution variant

Not intended as default for:
- teacher
- parent
- student

---

# 12. Success Criteria

The Chairman dashboard succeeds when:

- leadership can assess institution health within 30 seconds
- financial health is immediately visible
- risks are surfaced proactively
- drilldowns lead to meaningful detail
- AI insights are understandable and useful
- campus comparisons help decision-making