# Wireframe Spec (Dashboard/Card-Driven)

## 1. Canonical App Shell
- Left rail: module icons + active indicator + logout.
- Top bar: global search, notifications, profile, primary quick action.
- Content area: cards/charts/tables in a 12-column responsive grid.

## 2. Dashboard Template

## Row A: KPI Summary
- 4 to 6 compact KPI cards.
- Card content: title, value, trend indicator, period label.

## Row B: Analytics + Side Panel
- Left (8 columns): chart panel (bar/line/stack).
- Right (4 columns): top items, pending approvals, alerts.

## Row C: Operational Queue
- Full-width table or card-list with filters and bulk action control.

## 3. Operational List Template
- Top: status tabs + counts (`All`, `Pending`, `Active`, `Rejected`).
- Filters: search, sort, date, campus, role, advanced filters.
- View toggle: `Card` / `Table`.
- Card mode: 4-column desktop, 2-column tablet, 1-column mobile.
- Inline actions: `View`, `Edit`, `Approve`, `Reject`, `Publish`.

## 4. Entity Card Pattern
- Header: avatar/icon + name + status chip + overflow menu.
- Body: 4-6 key fields (ID, campus, class/department, last activity).
- Footer: quick metrics + primary/secondary action buttons.

## 5. Form/Workflow Pattern
- Stepper layout for long flows (admission, payroll run).
- Sticky action footer (`Save Draft`, `Submit`, `Approve`).
- Inline validation + summary error panel.

## 6. Screen Priorities for Wireframing
- Priority 1:
  - Company/Chairman dashboard
  - Student list + profile
  - Attendance marking
  - Fees collection
  - Payroll processing
- Priority 2:
  - Transport overview + SOS console
  - Notification dispatch
  - Role-permission matrix + effective access

## 7. States to Design per Screen
- Default with data
- Loading (skeleton)
- Empty state with CTA
- Error/retry state
- No-access state

## 8. Responsive Breakpoints
- Desktop: `>=1200px`
- Laptop: `992-1199px`
- Tablet: `768-991px`
- Mobile: `<768px`

## 9. Handoff Checklist
- Every screen must map to requirement IDs (`FR`, `NFR`, `UI`).
- Every primary action must map to permission code.
- Every data widget must define API source and refresh behavior.
