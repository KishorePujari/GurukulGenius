# Gurukul Genius UAT Test Cases v1.1

Source: `CONSOLIDATED_BRD_SRS_v1.1.md`, `MVP_UAT_CHECKLIST.md`

## 1. Execution Rules
- Validate both UI visibility and API authorization for each scenario.
- Execute tests role-wise across at least one institution and one campus context.
- Mark evidence for each case: screenshot + API log snippet where relevant.

## 2. Core UAT Packs

## Pack A: Login, Profile, and Access
- TC-A01: Mobile+Password login success and failure paths.
- TC-A02: OTP request/verify when institution toggle is ON.
- TC-A03: Single-profile auto-entry and multi-profile selector behavior.
- TC-A04: Role switch and campus switch reflect effective permissions.
- TC-A05: Account override (`ALLOW`/`REVOKE`) precedence works.
- TC-A06: `GET /v1/auth/me/context` returns active profile and full profile switch list.

## Pack B: Academic Operations
- TC-B01: Attendance session create, mark (grid/list/seating), finalize.
- TC-B02: Attendance reminder and absence alert generation.
- TC-B03: Timetable create/update/publish and role-specific views.
- TC-B04: Exam term setup, marks entry, mark sheet/report-card output.
- TC-B05: Homework publish and submission tracking flow.

## Pack C: Fees and Finance
- TC-C01: Fee configuration and billing cycle behavior.
- TC-C02: Invoice creation + manual collection + allocation recalculation.
- TC-C03: Online payment intent and reconciliation flow.
- TC-C04: Discount approval and late-fee rule application.
- TC-C05: Finance export and GST report generation.

## Pack D: HR, Payroll, and Payslip
- TC-D01: Staff profile lifecycle + documents + campus assignment.
- TC-D02: Staff transfer initiate/approve/reject with audit.
- TC-D03: Payroll preview/run/lock/publish/recompute flow.
- TC-D04: Tax/statutory settings update and validation.
- TC-D05: Payslip self-view/admin-view/bulk-download/publish audit.

## Pack E: Transport, Communication, and Notifications
- TC-E01: Route tracking + arrival alerts + SOS escalation.
- TC-E02: RFID entry/exit alerts and transport attendance visibility.
- TC-E03: In-app, SMS, email, WhatsApp notification dispatch.
- TC-E04: Push registration and push delivery for Android+iOS WebView.
- TC-E05: Retry and dead-letter behavior after dispatch failures.

## Pack F: Dashboard, UI, and NFR
- TC-F01: Role dashboards show KPI cards + charts + action widgets.
- TC-F02: Sidebar/header/search/filter/sort patterns consistent across modules.
- TC-F03: Card and table modes for major operational lists.
- TC-F04: Responsive behavior on desktop/tablet/mobile breakpoints.
- TC-F05: `/v1/health` and `/v1/ready` operational checks pass.

## 3. Test Case Template
Use for each case:
- Test Case ID:
- Requirement IDs:
- Role(s):
- Preconditions:
- Steps:
- Expected Result:
- Actual Result:
- Status: Pass/Fail/Blocked
- Evidence:
- Defect ID (if any):

## 4. Sign-off
- Tenant:
- Test Date:
- Tester Name:
- Passed Count:
- Failed Count:
- Open Critical Defects:
- Approved for Pilot: Yes/No
