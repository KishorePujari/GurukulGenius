# Dashboards UI Behavior

## Core Navigation Pattern

### Top Workspace Tabs
Always available according to role:
- Dashboard
- Tasks
- Notifications
- Profile
- Guru

### Dashboard Module Tabs
Appear inside Dashboard and are role-aware.

These tabs must feel distinct from the global workspace tabs.

---

## Dashboard Page Layout Pattern

### Row 1
- page heading or active tab title
- summary note / last refreshed
- scope filters
- refresh action

### Row 2
- KPI cards

### Row 3
- trend charts
- donut/radial chart
- ranking / comparison panel

### Row 4
- actionable detail table
- exception queue
- drilldown list

---

## Device Behavior

### Desktop
- multi-column dashboard layout
- KPI rows + charts + tables
- side-by-side panels
- persistent filters where useful

### Tablet
- 2-column card/grid dashboard layout
- simplified chart widths
- stacked secondary tables

### Mobile
- stacked KPI cards
- one chart panel at a time
- horizontal tab scroller
- reduced but essential drilldown actions
- focus on summary and high-priority exceptions

---

## UX Rules

- KPI cards must be clickable if drilldown exists
- active filters must be visible
- rankings and exceptions must be easy to scan
- empty state must explain why there is no data
- widgets must not show legacy ERP clutter
- refresh/loading state must be visible
- widgets should support independent loading where possible