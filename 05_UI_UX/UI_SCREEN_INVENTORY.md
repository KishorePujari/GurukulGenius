# UI Screen Inventory

Source: `CONSOLIDATED_BRD_SRS_v1.1.md` (`UI-001` to `UI-024`)

## 1. Global Screens
- `AUTH_LOGIN`: Mobile + password login, optional OTP entry.
- `PROFILE_SELECTOR`: Multi-profile selection and context switch.
- `ROLE_SWITCHER`: Active role switch panel.
- `GLOBAL_SEARCH`: Cross-module quick search overlay.
- `NOTIFICATION_CENTER`: In-app notifications, filters, mark-read.

## 2. Dashboard Screens
- `DASHBOARD_COMPANY`: Cross-institution KPIs, governance widgets.
- `DASHBOARD_CHAIRMAN`: Overview, finance, workforce, academics, operations.
- `DASHBOARD_SUPER_ADMIN`: Institution operations + approvals.
- `DASHBOARD_CAMPUS_ADMIN`: Campus-level pending actions and controls.
- `DASHBOARD_PRINCIPAL`: Academics, attendance, exam and teacher insights.
- `DASHBOARD_TEACHER`: Timetable, attendance queue, homework.
- `DASHBOARD_PARENT`: Learning feed, dues, attendance, communication.
- `DASHBOARD_STUDENT`: Timetable, tasks, report cards.
- `DASHBOARD_OPS`: Fee collector/security/driver/module-specific cards.

## 3. Core Module Screens

## 3.1 Admissions and Student Lifecycle
- `ADMISSION_PIPELINE`: Enquiry -> follow-up -> convert board/card mode.
- `STUDENT_LIST`: Card + table mode, filters, quick actions.
- `STUDENT_PROFILE`: Identity, academics, health, behavior timeline.
- `STUDENT_LIFECYCLE_ACTIONS`: Promotion, transfer, leave, TC workflows.

## 3.2 Academics
- `ATTENDANCE_MONITOR`: Session list, pending counters, defaulter alerts.
- `ATTENDANCE_MARKING`: Grid/list/seating marking views.
- `TIMETABLE_BOARD`: Schedule grid with drag/drop and publish.
- `EXAM_SETUP`: Terms, subjects, grading templates.
- `MARKS_ENTRY`: Fast mark entry + validation.
- `REPORT_CARD`: Generate/view/export report cards.
- `HOMEWORK_DIARY`: Publish, submissions, status tracking.

## 3.3 Fees and Finance
- `FEE_DASHBOARD`: Due snapshot, collection trend, reminders.
- `FEE_CONFIG`: Components, billing cycles, class mappings.
- `INVOICE_COLLECTION`: Invoice + payment + allocation panel.
- `PAYMENT_RECON`: Online payment reconciliation queue.
- `DISCOUNT_APPROVAL`: Pending discount requests.
- `FINANCE_REPORTS`: GST/report exports.

## 3.4 HR, Payroll, and Payslip
- `STAFF_MASTER`: Staff profile and documents.
- `STAFF_TRANSFER`: Initiate/approve/reject transfer workflow.
- `PAYROLL_SETTINGS`: Components/formula/schedule/routing.
- `PAYROLL_PROCESSING`: Preview, run, lock, publish, recompute.
- `HR_SETTINGS`: Validation/masking/mandatory-doc rules.
- `TAX_SETTINGS`: Statutory components and regime defaults.
- `PAYSLIP_CENTER`: Self/admin view, bulk download, publish audit.
- `PAYROLL_ACCESS`: Optional maker-checker and override controls.

## 3.5 Communication and Notifications
- `ANNOUNCEMENTS_EVENTS`: Circulars, events, media feed.
- `MESSAGING_CENTER`: Parent-teacher guarded messaging.
- `NOTIFICATION_POLICY`: Trigger and channel rules.
- `NOTIFICATION_DISPATCH`: Retry/dead-letter management.

## 3.6 Transport and Safety
- `TRANSPORT_OVERVIEW`: Route and live movement map.
- `BOARDING_TRACKER`: Boarding/deboarding confirmations.
- `SOS_CONSOLE`: Alert queue and escalation actions.
- `ENTRY_EXIT_ALERTS`: RFID notifications view.

## 3.7 Governance and Access
- `ROLE_PERMISSION_MATRIX`: Role x functionality mapping.
- `FEATURE_FLAGS`: Product/institution/campus feature toggles.
- `FUNCTIONALITY_OVERRIDE`: Account-level allow/revoke overrides.
- `EFFECTIVE_ACCESS_VIEWER`: Final computed permissions.
- `ACCESS_AUDIT`: Security denials and access timeline.

## 4. Shared UI Patterns Required on All Major Screens
- Top utility bar: search, notifications, profile, quick create.
- Left rail/sidebar navigation with icon + active state.
- Status tabs/counters above data views.
- Sticky action row for key actions (create/approve/publish/run).
- Standard states: loading, empty, error, no-permission.
