# Dashboard Landing Experience

This document defines the premium landing-page experience for Gurukul Genius dashboards.

It expands the core dashboard module by specifying:

- dashboard-first landing behavior
- top workspace navigation experience
- inner dashboard tab experience
- smart highlights bar
- drilldown-first widget behavior
- role-sensitive dashboard defaults

This file is an experience-layer specification and should work together with:
- overview.md
- screens.md
- ui_behavior.md
- technical_spec.md

---

# 1. Landing Principle

Dashboard is the default landing page after login.

The landing page must feel like a command center and provide:

- immediate situational awareness
- actionable exceptions
- role-specific relevance
- drilldown access to detail pages
- modern premium visual hierarchy

Dashboard must not feel like a static reporting page.

---

# 2. Top Workspace Tabs

These are the primary work-mode tabs and must remain visible at the top level.

- Dashboard
- Tasks
- Notifications
- Profile
- Guru

These are not module tabs.
They are workspace tabs.

## Behavior Rules
- Dashboard opens by default after login
- Tasks is action-first
- Notifications is communication-first
- Profile is self/account/settings
- Guru is AI assistant workspace

---

# 3. Dashboard Inner Module Tabs

Inside the Dashboard workspace, show role-aware module tabs.

## Example: Chairman / Founder
- Overview
- Academics
- Finance
- Workforce
- Operations
- Transport
- Communication
- AI Insights

## Example: Principal
- Overview
- Attendance
- Academics
- Teachers
- Students
- Communication
- AI Insights

## Example: Teacher
- Today
- Attendance
- Homework
- Classes
- Students
- Messages

## Example: Parent
- Overview
- Attendance
- Fees
- Homework
- Timetable
- Transport
- Messages
- Progress

---

# 4. Smart Highlights Bar

A high-visibility summary strip should appear at the top of Dashboard where data exists.

Examples:
- 5 students at academic risk
- ₹1.2L fee amount at risk
- 2 buses delayed
- 3 high-severity compliance issues
- 18 unread critical notifications

## Rules
- each highlight must be clickable
- clicking opens drilldown or target dashboard tab
- show only high-value items
- do not overload with more than 5 highlight chips/cards

---

# 5. Dashboard Layout Pattern

Each dashboard tab should follow this structure.

## Row 1: Context and Filters
- active tab title
- subtitle or last refreshed
- institution/campus switch if allowed
- academic year/date/month filters
- refresh action

## Row 2: KPI Cards
- top summary metrics
- each KPI card should be clickable where a drilldown exists

## Row 3: Visual Analytics
- trend chart
- donut/radial KPI
- comparison panel
- map panel where relevant

## Row 4: Exceptions and Actionable Lists
- exception list
- pending queue
- rankings
- drilldown table

---

# 6. Drilldown-First Behavior

Every major KPI, ranking row, chart segment, and exception row should support drilldown.

Examples:
- Low attendance students -> student attendance list
- Outstanding fees -> overdue invoice list
- Delayed trips -> trip monitor
- Pending appraisals -> appraisal review queue

## Rules
- drilldown target must be defined in widget metadata
- if drilldown does not exist, card should not appear clickable
- drilldown should preserve active filters where possible

---

# 7. Empty-State Guidance

When a dashboard widget has no data, it should not appear blank.

It should explain:
- why no data exists
- whether the issue is missing setup or true zero-state
- what action to take next

Examples:
- No attendance compliance data yet. Configure attendance sessions or section mappings.
- No fee trend available. Generate invoices for the selected period.
- No transport incidents in the selected date range.

---

# 8. Role-Specific Default Tab Rules

System should select the default inner dashboard tab based on role.

Suggested defaults:
- COMPANY_CEO -> Overview
- CHAIRMAN_FOUNDER -> Overview
- SUPER_ADMIN -> Overview or Operations
- CAMPUS_ADMIN -> Operations
- PRINCIPAL -> Attendance
- TEACHER -> Today
- PARENT -> Overview
- STUDENT -> Overview
- FINANCE -> Finance
- HR_ADMIN -> Workforce
- LIBRARIAN -> Operations or Library slice if enabled

---

# 9. Premium UX Rules

The dashboard should feel premium and modern.

Recommended behaviors:
- smooth state transitions
- KPI value animation on load
- subtle hover elevation on cards
- clear loading skeletons
- no cluttered legacy tables above the fold
- charts must be readable and responsive
- tab transitions should feel fast and clean

---

# 10. AI Insight Placement

AI should not feel separate from the rest of the dashboard.
It should appear in two ways:

## Embedded AI Insights
Small AI recommendation cards inside module tabs.

Examples:
- Attendance tab: 5 students likely to fall below threshold
- Finance tab: these families are likely to delay payment
- Workforce tab: overloaded teacher schedule detected

## Dedicated AI Insights Tab
A full dashboard tab for predictive and recommendation-driven widgets.

---

# 11. Non-Negotiable Rules

- Dashboard remains the default landing page
- top workspace tabs remain distinct from inner module tabs
- KPI cards and exceptions should be actionable
- role-specific defaults must be respected
- empty states must be meaningful
- AI insights should be embedded and centralized
- dashboard experience must work across desktop, tablet, and mobile