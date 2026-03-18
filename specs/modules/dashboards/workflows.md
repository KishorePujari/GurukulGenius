# Dashboards Workflows

## 1. Login to Landing Dashboard Workflow
1. User logs in.
2. System resolves active role/profile.
3. Dashboard becomes default landing page.
4. System selects default module tab based on role.
5. Dashboard widgets load using role-aware scope.

Examples:
- Chairman -> Overview
- Principal -> Attendance or Academics
- Teacher -> Today/Attendance
- Parent -> Overview

---

## 2. Dashboard Module Tab Workflow
1. User clicks a module tab inside Dashboard.
2. Filters for that module load.
3. KPI widgets and graphs refresh.
4. Drilldown-ready tables and rankings become visible.

---

## 3. KPI Drilldown Workflow
1. User clicks a KPI card, chart segment, ranking row, or exception row.
2. System opens detailed list/table/screen for that KPI.
3. User may continue into module-specific workflow.

Example:
Outstanding Fees -> overdue invoices screen.

---

## 4. Filter Refresh Workflow
1. User changes institution/campus/date/month/academic year filter.
2. Dashboard scope recalculates.
3. Widget queries rerun.
4. Graphs, cards, and tables update together.

---

## 5. Empty State Guidance Workflow
1. Dashboard widget returns no usable data.
2. Widget shows explanation.
3. If appropriate, widget suggests setup or missing mapping action.
4. User may navigate to setup screen.

Example:
No attendance compliance rows -> configure section assignments or attendance sessions.

---

## 6. Dashboard Personalization Workflow
1. User opens dashboard preferences where allowed.
2. Reorders tabs/widgets or saves preferred filter scope.
3. Preferences are saved.
4. Future visits restore dashboard preference state.