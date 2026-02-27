# Gurukul Genius Consolidated BRD + SRS

Version: 1.0  
Prepared on: 2026-02-27  
Prepared from source folders:
- `/Users/kp020987/Documents/Gurukul Genius`
- `/Users/kp020987/Documents/New Project`

## 1. Purpose
Define a single consolidated Business Requirements Document (BRD) and Software Requirements Specification (SRS) for Gurukul Genius, merging high-level product requirements with implementation-oriented backlog, RBAC, and UAT criteria.

## 2. Product Vision and Commercial Model
- Product: AI-powered, offline-first, multi-tenant School Intelligence OS.
- Geography: Karnataka and Andhra (initial focus).
- Stakeholder value: Student, Parent, Teacher, Operations, Management.
- Commercial model: Setup fee + per-student subscription + AMC.
- Outcome promise: safety visibility, academic intelligence, parent engagement, operational automation, decision-ready management insights.

## 3. Stakeholders and User Roles
- Company roles: `COMPANY_CEO`, `COMPANY_ASSOCIATE`.
- Institution leadership: `CHAIRMAN_FOUNDER`, `SUPER_ADMIN`, `CAMPUS_ADMIN`.
- Academic roles: `PRINCIPAL`, `TEACHER`.
- Operations roles: `FEE_COLLECTOR`, `HR_ADMIN`, `LIBRARIAN`, `SECURITY`, `DRIVER`, `HOSTEL_WARDEN`, `ATTENDANT`.
- End users: `PARENT`, `STUDENT`.

## 4. Scope
### 4.1 In Scope
- Multi-tenant architecture (Company -> Institution -> Campus).
- Central authentication, profile switching, role and campus context switching.
- RBAC + feature flags + account-level overrides + effective access audit.
- Full school operations modules:
  - Admissions and student lifecycle.
  - Academics (attendance, timetable, exams, LMS/homework).
  - Fees and finance.
  - HR/payroll and compliance.
  - Transport and student safety.
  - Communication and notifications.
  - Dashboards and analytics.
  - AI assistant and intelligence modules.
  - Inventory/assets and library.

### 4.2 Out of Scope (Current Explicit Docs)
- No explicit requirement for hardware procurement workflows.
- No explicit requirement for accounting ERP replacement beyond integrations/exports.
- No explicit requirement for monthly/yearly release cadence changes beyond sprint model.

## 5. Functional Requirements

## 5.1 Platform, Authentication, and Session
- FR-001: System shall provide central auth server-based login.
- FR-002: System shall support mobile + password login.
- FR-003: System shall support optional OTP based on institution toggle.
- FR-004: System shall support first-login password change and password policy enforcement.
- FR-005: System shall support device biometric/device-auth support path.
- FR-006: System shall support shared session behavior across application servers.
- FR-007: System shall support single-profile auto-entry and multi-profile selection.

## 5.2 Multi-Tenant and Access Governance
- FR-008: System shall enforce strict tenant data isolation.
- FR-009: System shall support Company, Institution, and Campus hierarchy.
- FR-010: System shall support multi-role users and role-union dashboard behavior.
- FR-011: System shall enforce role-permission matrix at UI and API layers.
- FR-012: System shall support product-, institution-, and campus-level feature flags.
- FR-013: System shall support account-level `ALLOW`/`REVOKE` overrides.
- FR-014: Effective access resolution shall follow precedence:
  1. Feature flag/scope check
  2. Role baseline mapping
  3. Account override
  4. Final effective access
- FR-015: System shall provide access-audit and denial-monitor visibility.

## 5.3 Master Data and Setup
- FR-016: System shall support master management for institution, campus, board, department, subject, academic year, courses, sections, users, and feature flags.
- FR-017: System shall support course-subject mapping and campus course enablement.
- FR-018: System shall support role catalog, functionality catalog, and feature catalog.

## 5.4 Admission and Student Lifecycle
- FR-019: System shall support enquiry -> follow-up -> admission conversion.
- FR-020: System shall auto-create parent account during admission flow.
- FR-021: System shall support student CRUD, bulk import, and lifecycle states.
- FR-022: System shall support promotion, transfer, TC, leave, and termination flows.
- FR-023: System shall support student behavior and health record management.
- FR-024: System shall capture lifecycle audit logs for critical transitions.

## 5.5 Academics
- FR-025: Attendance module shall support RFID, biometric, period-wise, list/grid/seating views.
- FR-026: Attendance module shall generate reminders and absence alerts.
- FR-027: Timetable module shall support auto-scheduler + drag/drop editing.
- FR-028: Timetable publish shall instantly reach teacher/student/parent channels.
- FR-029: Exam engine shall support setup, grading, marks entry, mark sheets, analytics.
- FR-030: LMS shall support online classes, content bank, assignments, IEP, and learning analytics.
- FR-031: Digital diary/homework flows shall support publishing and submission tracking.

## 5.6 Fees and Finance
- FR-032: Fees shall support monthly/quarterly/annual/advance/custom billing cycles.
- FR-033: Fees shall support class/component-based configuration and family billing.
- FR-034: Fees shall support due engine, reminders, and discount approval workflows.
- FR-035: System shall support invoice creation, manual collection, allocation, and due recalculation.
- FR-036: System shall support online payment intent, reconciliation, and exception handling.
- FR-037: System shall support late fee rules and fee routing to multiple accounts.
- FR-038: System shall support finance exports and GST-ready reporting.

## 5.7 HR, Payroll, and Payslip
- FR-039: HR shall support leave workflows, appraisal, payroll overrides, salary history.
- FR-040: Staff management shall include profile lifecycle, campus assignment, qualifications, documents, and compliance fields.
- FR-041: Staff transfer shall support initiate/approve/reject/effective-date/history/audit.
- FR-042: Payroll processing shall support preview, run, lock/unlock, publish, retry/recompute, and run dashboard.
- FR-043: Payroll settings shall support salary components, formula modes, schedule, and routing.
- FR-044: HR settings shall support validation and mandatory-document rules by staff type.
- FR-045: Tax settings shall support old/new regime defaults and statutory components (PF/ESI/PT/TDS).
- FR-046: Payslip center shall support self-view, admin all-view, bulk download/print, and publish audit.
- FR-047: Payroll access controls shall support role-level and user-level time-bound overrides with maker-checker separation.

## 5.8 Communication and Notifications
- FR-048: Communication module shall support SMS templates, official WhatsApp API, email, in-app notifications.
- FR-049: System shall support in-house chat/call/video where enabled.
- FR-050: Notification engine shall support policy-driven triggers and retries/dead-letter handling.
- FR-051: Push registration/delivery shall support Android and iOS WebView wrappers.

## 5.9 Transport and Safety
- FR-052: Transport module shall support route planning, GPS tracking, and driver compliance.
- FR-053: Transport shall support boarding/deboarding and bus attendance visibility.
- FR-054: Transport shall support arrival alerts, SOS escalation workflows, and geofence alerts.
- FR-055: Entry/exit RFID alerts shall be supported for safety visibility.
- FR-056: Transport reporting shall include P&L and operational dashboards.

## 5.10 Dashboards, Reporting, and Analytics
- FR-057: System shall provide role-based dashboards for all defined user roles.
- FR-058: Chairman dashboard shall include overview, finance, workforce, academics, and operations.
- FR-059: Pending actions widget shall be mandatory on dashboards.
- FR-060: Management command center shall provide live KPI insights across attendance, fees, staffing, admissions.
- FR-061: Reports engine shall support CSV/Excel exports and decision report generation.

## 5.11 AI and Assistant
- FR-062: AI layer shall support academic risk prediction and fee risk prediction.
- FR-063: AI layer shall support timetable optimization and remark generation.
- FR-064: AI layer shall support compliance assistance and role-aware assistant experience (Guru).
- FR-065: AI roadmap shall include learning-gap detection, parent weekly summaries, behavior pattern signals, and dropout risk alerts.
- FR-066: Assistant shall provide role-specific quick questions and company-role tenant selector behavior.

## 5.12 Library and Inventory
- FR-067: Library shall support barcode cataloging, issue/return, fines, and return alerts.
- FR-068: Inventory/assets shall support asset tracking, store operations, and expense management.

## 6. Permission and Capability Requirements

## 6.1 RBAC Baseline
- System shall maintain default role-permission matrix (seeded baseline).
- System shall support wildcard access for designated company-level roles only.
- System shall prevent unrelated module visibility for limited operational roles.

## 6.2 New Payroll Capability Codes (Required)
- `staff.master.view`, `staff.master.manage`, `staff.document.view`, `staff.document.manage`, `staff.subject.assign`
- `staff.transfer.view`, `staff.transfer.create`, `staff.transfer.approve`, `staff.transfer.reject`
- `payroll.settings.view`, `payroll.settings.manage`, `payroll.schedule.manage`, `payroll.routing.manage`
- `payroll.processing.view`, `payroll.processing.run`, `payroll.processing.unlock`, `payroll.processing.publish`, `payroll.processing.recompute`
- `payroll.tax.view`, `payroll.tax.manage`, `payroll.statutory.manage`
- `payslip.self.view`, `payslip.all.view`, `payslip.download`, `payslip.bulk.download`, `payslip.publish`

## 7. Non-Functional Requirements
- NFR-001: Platform shall be offline-first where supported, with sync queue and retry handling.
- NFR-002: Critical API performance target: P95 < 2s (platform hardening exit criteria).
- NFR-003: Security shall enforce API authz, URL access controls, lockout/rate-limit policies.
- NFR-004: All critical actions and denials shall be auditable.
- NFR-005: System shall support backups and restore drills (staging minimum).
- NFR-006: Reliability shall include retry patterns, dead-letter handling, and token refresh robustness.
- NFR-007: Mobile UX shall support Android/iOS WebView responsive behavior.
- NFR-008: Platform shall support localization/i18n content packs.
- NFR-009: Observability shall include health/ready checks and operational runbooks.

## 8. Acceptance Criteria and UAT

## 8.1 Global Acceptance Criteria
- Role validation completed.
- Offline test cases completed.
- Audit log verification completed.
- Regression checklist completed.

## 8.2 MVP UAT Minimum Sign-Off
- Login/profile switch scenarios pass.
- Role/access controls and overrides pass.
- Attendance E2E including offline sync pass.
- Fees E2E including online reconciliation pass.
- Notifications including retry/dead-letter pass.
- Timetable and exams core scenarios pass.
- Student lifecycle scenarios pass.
- Operational checks (`/v1/health`, `/v1/ready`, runner status, backup/restore, rate limit) pass.

## 9. Delivery Roadmap Requirements (10 Sprints)
- Sprint 0: Platform hardening, sync reliability, security/denials, CI gates.
- Sprint 1: Parent daily value loop (learning feed, homework, PTM, messaging).
- Sprint 2: Safety and transport trust loop (tracking, alerts, SOS, RFID).
- Sprint 3: Fee and finance automation (schedules, reminders, reconciliation, GST).
- Sprint 4: Teacher productivity (attendance velocity, lesson plans, faster report cards).
- Sprint 5: Management command center (live KPIs and decision panels).
- Sprint 6: AI copilot V1 (predictions, summaries, drafting assistance).
- Sprint 7: Branding/growth (themes, custom domain, microsite, localization packs).
- Sprint 8-9: Career and holistic growth module (portfolio, scholarships, co-curricular analytics).
- Cross-cutting each sprint: role-functionality governance, feature toggles, overrides, audits.

## 10. Traceability to Source Artifacts
- Product and high-level scope:
  - `/Users/kp020987/Documents/Gurukul Genius/product_overview.md`
  - `/Users/kp020987/Documents/Gurukul Genius/*.md` module files
- Roadmap and delivery:
  - `/Users/kp020987/Documents/New Project/PRODUCT_OS_BACKLOG.md`
- Functional training coverage and role expectations:
  - `/Users/kp020987/Documents/New Project/TESTER_TRAINING_GUIDE.md`
- Access baseline:
  - `/Users/kp020987/Documents/New Project/RBAC_DEFAULT_ROLE_PERMISSION_MATRIX.md`
  - `/Users/kp020987/Documents/New Project/RBAC_DEFAULT_ROLE_PERMISSION_MATRIX.csv`
  - `/Users/kp020987/Documents/New Project/RBAC_DEFAULT_ROLE_PERMISSION_LIST.csv`
- Payroll split and capability expansion:
  - `/Users/kp020987/Documents/New Project/STAFF_PAYROLL_SCREEN_SPLIT_PLAN.md`
- UAT sign-off baseline:
  - `/Users/kp020987/Documents/New Project/api/docs/MVP_UAT_CHECKLIST.md`

## 11. Open Decisions and Clarifications
- Confirm regulatory/compliance depth by state (beyond listed statutory components).
- Confirm hard SLA/SLOs for all modules (currently only partial explicit metrics).
- Confirm exact AI model governance (review workflow, explainability, privacy boundaries).
- Confirm production cutover plan for payroll screen split and migration sequencing.
- Confirm if branded microsite/content management requires separate CMS requirements.

## 12. Prioritization and Effort (v1.1)
Legend:
- MoSCoW: `M` = Must, `S` = Should, `C` = Could, `W` = Won't (this release line).
- Effort: `S` = Small, `M` = Medium, `L` = Large.

### 12.1 Functional Requirements (FR)

| Requirement | Priority | Effort |
| --- | --- | --- |
| FR-001 | M | M |
| FR-002 | M | S |
| FR-003 | S | S |
| FR-004 | M | M |
| FR-005 | S | M |
| FR-006 | M | M |
| FR-007 | M | M |
| FR-008 | M | L |
| FR-009 | M | M |
| FR-010 | M | M |
| FR-011 | M | L |
| FR-012 | M | M |
| FR-013 | M | M |
| FR-014 | M | M |
| FR-015 | M | M |
| FR-016 | M | L |
| FR-017 | M | M |
| FR-018 | M | M |
| FR-019 | S | M |
| FR-020 | S | S |
| FR-021 | M | L |
| FR-022 | M | L |
| FR-023 | S | M |
| FR-024 | M | M |
| FR-025 | M | L |
| FR-026 | S | M |
| FR-027 | M | L |
| FR-028 | S | M |
| FR-029 | M | L |
| FR-030 | S | L |
| FR-031 | S | M |
| FR-032 | M | M |
| FR-033 | M | M |
| FR-034 | M | M |
| FR-035 | M | M |
| FR-036 | M | L |
| FR-037 | S | M |
| FR-038 | S | M |
| FR-039 | S | M |
| FR-040 | M | L |
| FR-041 | S | M |
| FR-042 | S | L |
| FR-043 | S | M |
| FR-044 | S | M |
| FR-045 | S | M |
| FR-046 | S | M |
| FR-047 | S | M |
| FR-048 | M | M |
| FR-049 | C | L |
| FR-050 | M | L |
| FR-051 | M | M |
| FR-052 | S | M |
| FR-053 | S | M |
| FR-054 | S | M |
| FR-055 | S | M |
| FR-056 | C | M |
| FR-057 | M | M |
| FR-058 | S | M |
| FR-059 | M | S |
| FR-060 | S | L |
| FR-061 | M | M |
| FR-062 | C | L |
| FR-063 | C | M |
| FR-064 | S | M |
| FR-065 | C | L |
| FR-066 | S | M |
| FR-067 | C | M |
| FR-068 | C | M |

### 12.2 Non-Functional Requirements (NFR)

| Requirement | Priority | Effort |
| --- | --- | --- |
| NFR-001 | M | L |
| NFR-002 | M | M |
| NFR-003 | M | L |
| NFR-004 | M | M |
| NFR-005 | M | M |
| NFR-006 | M | M |
| NFR-007 | S | M |
| NFR-008 | S | M |
| NFR-009 | M | M |

## 13. Release-Line Recommendation
- Foundation release (Must): all `M` items.
- Growth release (Should): all `S` items.
- Premium/innovation line (Could): all `C` items.
- Current line has no explicit `W` items tagged.

## 14. UI/UX Direction (Added from Visual Reference)
The product UI shall follow a modern, high-clarity, card-driven interface style similar to the provided visual direction.

## 14.1 Layout and Navigation
- UI-001: Dashboard-first layout with summary KPIs at top and actionable data below.
- UI-002: Left navigation rail/sidebar with icon-led modules and clear active state.
- UI-003: Header utility zone for global search, notifications, profile, and quick-create actions.
- UI-004: Role dashboards shall use widget composition (cards, charts, tables, activity feed) with configurable visibility by role.

## 14.2 Visual Style
- UI-005: Use soft neutral surfaces, rounded cards, subtle shadows, and high whitespace density.
- UI-006: Apply a consistent accent-color system for statuses, actions, and highlights.
- UI-007: Emphasize micro-hierarchy with typography scale, muted metadata, and strong section titles.
- UI-008: Maintain visual consistency across web, Android WebView, and iOS WebView wrappers.

## 14.3 Data Presentation Patterns
- UI-009: Primary operational lists should support card-grid and table modes where relevant.
- UI-010: Entity cards (student/staff/fee record) shall show key identity, status chips, and quick actions.
- UI-011: Dashboard analytics shall combine compact KPI cards with chart panels and recent activity panes.
- UI-012: High-frequency workflows (attendance, fees, payroll) shall expose one-click actions from list/card surfaces.

## 14.4 Interaction and Usability
- UI-013: Global search and per-module filters shall be available on all major operational screens.
- UI-014: Filter interactions shall support saved views/presets for frequent role workflows.
- UI-015: Sort, status tabs, and quick counters shall be visible above dense operational datasets.
- UI-016: Contextual actions (`Create`, `Approve`, `Publish`, `Run`) shall remain visible without deep navigation.

## 14.5 Responsiveness and Accessibility
- UI-017: Desktop-first dense layout with responsive tablet/mobile adaptation.
- UI-018: Minimum touch target sizing and spacing shall be enforced for mobile usability.
- UI-019: Color contrast and readable font sizing shall meet accessibility standards for admin workflows.
- UI-020: Keyboard-friendly navigation shall be supported on core web workflows.

## 14.6 Governance for UI Implementation
- UI-021: New module screens shall conform to shared design tokens (spacing, radius, elevation, colors, typography).
- UI-022: Any legacy/plain ERP-style page shall be refactored to card-led, action-first patterns during module upgrades.
- UI-023: Permission-based UI visibility shall be enforced uniformly for menus, cards, and inline actions.
- UI-024: Empty states, loading states, and error states shall follow one common design language.
