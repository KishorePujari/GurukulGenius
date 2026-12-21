# School OS master tracker

Baseline 2026-12-19. This is a source inventory and proposed pilot plan. No workflow has passed acceptance in this review. Use the [build priorities](module_priority.md) and [architecture](../architecture_overview.md) alongside this register.

[School-year pilot](#school-year-pilot) | [Module register](#module-register) | [Screen register](#screen-register) | [Coverage gaps](#coverage-gaps) | [Evidence log](#evidence-log)

## Feature access release gate

Apply these checks to every module and separately to view, manage, export and approval actions where supported. Record the feature code, permission, actor and target scope in the evidence log. Compare the effective access snapshot, sidebar, direct page, API result and resulting writes. Check cached sessions after each policy change.

| ID | Setup | Acceptance condition |
|---|---|---|
| ACCESS-01 | Product off, school and campus on, user granted | All schools denied, including existing sessions. Global off is final under the [architecture](../architecture_overview.md#32-rbac-and-overrides). |
| ACCESS-02 | Product on, school A off, school B on | School A denied even with campus on. B follows its own permissions. |
| ACCESS-03 | School enabled, campus A off and B on | A denied and B follows permissions. Test an actor with both campuses against each target campus. |
| ACCESS-04 | Role defaults grant view only | Reader opens, management navigation hidden and writes denied. Check management separately. |
| ACCESS-05 | School overrides teacher default | Only teachers in that school change. Check conflicting role assignments and explicit denials. |
| ACCESS-06 | One user revoked, another granted | Only the intended account changes within scope. A grant cannot override disabled features. Test expiry and removal. |
| ACCESS-07 | Change profile, ward or selected institution | Recompute target access. Never carry previous scope permissions or cached data forward. |
| ACCESS-08 | New feature or permission | Verify capability mapping, dependencies, denied actions and mutation audit before rollout. |

The [shared feature policy](../../api/src/services/feature-policy.ts) gives higher-level denials precedence. Run `npm --prefix api test` for policy and shell regressions. Verify actual permission mappings, targeted and aggregate campus queries, audit records and existing sessions against a test database before sign-off.

## Phase 2 permission inventory

Each prefix below uses `.view` and `.manage`. This tracks bindings, not end-to-end sign-off.

| Feature | Prefix | Notes |
| --- | --- | --- |
| CIRCULARS, DIGITAL_NOTICE_BOARD, HOMEWORK, DASHBOARD | circular, noticeboard, homework, dashboard respectively | Check for a single owner per permission |
| STUDENT_MANAGEMENT, TRANSPORT_MANAGEMENT | students, transport respectively | Require module permissions, not generic access administration |
| ATTENDANCE_* | attendance | Check the requested workflow; shared reads may serve multiple enabled workflows |
| STAFF_MANAGEMENT, FEES_MANAGEMENT | hr, fees respectively | Review shared payroll and finance mappings before splitting grants |

Run `npm --prefix api run check:capability-onboarding -- --preview-081 --inventory` to preview migration 081 twice and roll back. Review effective access before deploying through the migration runner. The migration changes bindings, not role grants. New channel management permissions are unassigned and do not implement delivery controls.

Run `npm --prefix api run check:capability-onboarding -- --preview-phase2 --inventory` for 081 and 082 together. Migration 082 separates Academics from Homework, fees from Finance, HR from the legacy payroll flag, users from login methods, and notification-center access from individual alert types. The new settings permissions do not authorize login or send notifications. Exams and Library start disabled. Migration 091 adds exam permissions and role grants without turning on EXAMS_MANAGEMENT.

Remaining shared permissions in the preview:

| Permissions | Review |
| --- | --- |
| attendance.view, attendance.manage | Workflow-specific checks already in place |
| hr.view, hr.manage | Separate staff, settings, leave policy and approval switches. Shared lookups serve any enabled HR workflow; validation rules can be read by staff management or settings, written only by settings. Verify with live roles before deployment. |
| users.view, users.manage, access_control.manage | Users uses effective users grants. Matrices require rbac.manage and overrides require functionality.override, with existing role hierarchy restrictions. Generic access administration does not confer these rights. |
| communication.view, communication.send, communication.reminder.manage, communication.sos.send, notifications.view | Shared inbox requires both centers. Publication types and reminders have separate checks. General composer requires broadcast or notification management; SOS requires communication.sos.send. Test live role and campus combinations before deployment. |

Check consumers of legacy notice, circular and homework actions before retirement. Review effective access before deployment: previously blocked grants may become effective even though role assignments do not change.

## Onboarding development status

The institution wizard supports optional first campus and current academic year creation in one transaction. The list checks campus, current year and admin account presence. One-click onboarding includes starter templates, administrator activation, job history and a readiness dashboard with controlled launch and suspension. Pending: step-level retries, full module defaults and live service health probes.

## School-year pilot

Use synthetic data for two institutions, two campuses and a parent with two wards in different sections. Follow the same student across steps. Owners are suggested business testers. Each checkbox represents a separate test, including when one screen serves several roles.

- [ ] **01 Platform admin** Provision both schools. Disable a capability globally, then at one institution. Confirm menu, direct page and API decisions agree. Restore the feature and check audit records.
- [ ] **02 Registrar** Convert an enquiry into one verified enrollment. Assign a section, guardian and fee plan. Retry the import without duplicating student or guardian records.
- [ ] **03 Academic coordinator** Publish a conflict-free timetable. Approve teacher leave and verify the substitute sees only the assigned sessions.
- [ ] **04 Teacher** Follow the [daily workflow](../modules/workflows/teacher_daily_flow.md). Mark a roster offline, reconnect twice and verify one saved session. Follow the [attendance flow](../modules/workflows/attendance_full_flow.md) for leave and corrections.
- [ ] **05 Parent** Follow the [parent journey](../modules/workflows/parent_journey.md). Switch wards, open homework from a push, answer a poll and verify a campus notice disappears after expiry.
- [ ] **06 Accounts office** Follow the [collection flow](../modules/workflows/finance_collection_flow.md). Replay a payment callback. Check one receipt, correct outstanding amount and a matching ledger entry.
- [ ] **07 Exam coordinator** Lock marks, approve results and release a report card. Correct one mark with an audit trail and verify the revised parent view.
- [ ] **08 Principal** Compare dashboard figures with attendance, fees and results for the same campus and period. Export a scoped report.
- [ ] **09 Registrar** Follow the [student lifecycle](../modules/workflows/student_lifecycle.md). Promote one student, transfer another, issue a certificate and retain prior-year history. Repeat rollover safely.

## Module register

P0 covers the first school pilot, P1 covers additional operations and P2 covers enhancements. Raise optional services to P0 where a pilot school depends on them. Review means source exists and needs testing. Partial indicates known gaps. Stub means a placeholder. Gap means no dedicated flow identified. Shared indicates overlapping or cross-module scope. Route links identify related code only.

Each module links to its full specification directory. S = screens, W = workflows, R = role rules, API = contracts, AC = acceptance criteria. Missing links indicate missing standard files. Check each linked criterion separately in the evidence log.

| Module | Priority | Baseline | Requirements | Related routes | First acceptance check |
|---|---|---|---|---|---|
| [authentication](../modules/authentication/) | P0 | Review | [S](../modules/authentication/screens.md) [W](../modules/authentication/workflows.md) [R](../modules/authentication/roles_permissions.md) [API](../modules/authentication/api_contracts.md) [AC](../modules/authentication/acceptance_criteria.md) | [auth](../../api/src/routes/auth.ts) | User signs in, resets password and switches profile. Expired sessions return to login. |
| [demo mode](../modules/demo_mode/) | P0 | Review | See folder | [auth](../../api/src/routes/auth.ts) | Visitor selects a role. Check sample-only data, blocked external sends and repeatable refresh. |
| [navigation](../modules/navigation/) | P0 | Shared | See folder | Check scope | Switch school and ward. Menus, badges and direct page access reflect the new context. |
| [users rbac](../modules/users_rbac/) | P0 | Review | [S](../modules/users_rbac/screens.md) [W](../modules/users_rbac/workflows.md) [R](../modules/users_rbac/roles_permissions.md) [API](../modules/users_rbac/api_contracts.md) [AC](../modules/users_rbac/acceptance_criteria.md) | [security](../../api/src/routes/security.ts) | Administrator revokes a grant. Verify next API call is denied and audit records the actor. |
| [software capabilities](../modules/software_capabilities/) | P0 | Review | [S](../modules/software_capabilities/screens.md) [W](../modules/software_capabilities/workflows.md) [R](../modules/software_capabilities/roles_permissions.md) [API](../modules/software_capabilities/api_contracts.md) [AC](../modules/software_capabilities/acceptance_criteria.md) | [software-capabilities](../../api/src/routes/software-capabilities.ts), [security](../../api/src/routes/security.ts) | Platform disables a module. Tenant and user grants cannot restore access. |
| [platform settings](../modules/platform_settings/) | P0 | Shared | [S](../modules/platform_settings/screens.md) [API](../modules/platform_settings/api_contracts.md) | [software-capabilities](../../api/src/routes/software-capabilities.ts) | Compare global and tenant settings with capability screens. Record overrides and rollback. |
| [institution onboarding](../modules/instituion_onboarding/) | P0 | Partial | [S](../modules/instituion_onboarding/screens.md) [W](../modules/instituion_onboarding/workflows.md) [R](../modules/instituion_onboarding/roles_permissions.md) [API](../modules/instituion_onboarding/api_contracts.md) [AC](../modules/instituion_onboarding/acceptance_criteria.md) | [institution](../../api/src/routes/institution.ts) | Provision a school, campus, admin and defaults. Repeating setup creates no duplicates. |
| [institution management](../modules/institution_management/) | P0 | Review | [S](../modules/institution_management/screens.md) [W](../modules/institution_management/workflows.md) [R](../modules/institution_management/roles_permissions.md) [API](../modules/institution_management/api_contracts.md) [AC](../modules/institution_management/acceptance_criteria.md) | [institution](../../api/src/routes/institution.ts) | Company admin creates and deactivates a school. Check access and audit history. |
| [institution campus](../modules/institution_campus/) | P0 | Review | [S](../modules/institution_campus/screens.md) [W](../modules/institution_campus/workflows.md) [R](../modules/institution_campus/roles_permissions.md) [API](../modules/institution_campus/api_contracts.md) [AC](../modules/institution_campus/acceptance_criteria.md) | [institution](../../api/src/routes/institution.ts) | Assign campus access. Single-campus users see only their campus in all lookups. |
| [master data](../modules/master_data/) | P0 | Review | [S](../modules/master_data/screens.md) [W](../modules/master_data/workflows.md) [R](../modules/master_data/roles_permissions.md) [API](../modules/master_data/api_contracts.md) [AC](../modules/master_data/acceptance_criteria.md) | [masters](../../api/src/routes/masters.ts) | Change a local master. Preserve historical records and other schools' values. |
| [academics](../modules/academics/) | P0 | Review | [S](../modules/academics/screens.md) [W](../modules/academics/workflows.md) [R](../modules/academics/roles_permissions.md) [API](../modules/academics/api_contracts.md) [AC](../modules/academics/acceptance_criteria.md) | [academics](../../api/src/routes/academics.ts) | Create sections and assign teachers. Verify teacher rosters match enrollment. |
| [students](../modules/students/) | P0 | Partial | [S](../modules/students/screens.md) [W](../modules/students/workflows.md) [R](../modules/students/roles_permissions.md) [API](../modules/students/api_contracts.md) [AC](../modules/students/acceptance_criteria.md) | [students](../../api/src/routes/students.ts) | Registrar enrolls a student and links guardians. Verify documents, promotion and transfer history. |
| [attendance](../modules/attendance/) | P0 | Review | [S](../modules/attendance/screens.md) [W](../modules/attendance/workflows.md) [R](../modules/attendance/roles_permissions.md) [API](../modules/attendance/api_contracts.md) [AC](../modules/attendance/acceptance_criteria.md) | [attendance](../../api/src/routes/attendance.ts) | Parent requests leave, teacher approves and marks attendance. Check duplicate prevention, correction audit and parent totals. |
| [homework](../modules/homework/) | P0 | Review | [S](../modules/homework/screens.md) [W](../modules/homework/workflows.md) [R](../modules/homework/roles_permissions.md) [API](../modules/homework/api_contracts.md) [AC](../modules/homework/acceptance_criteria.md) | [homework](../../api/src/routes/homework.ts), [notifications](../../api/src/routes/notifications.ts) | Teacher publishes once. Correct ward sees assignment, submits and receives feedback. Edits do not resend. |
| [circulars](../modules/circulars/) | P0 | Review | [S](../modules/circulars/screens.md) [W](../modules/circulars/workflows.md) [R](../modules/circulars/roles_permissions.md) [API](../modules/circulars/api_contracts.md) [AC](../modules/circulars/acceptance_criteria.md) | [circulars](../../api/src/routes/circulars.ts), [notifications](../../api/src/routes/notifications.ts) | Publish targeted poll. Verify per-ward answers, pending responders and matching analytics. |
| [digital notice board](../modules/digital_notice_board/) | P0 | Partial | [S](../modules/digital_notice_board/screens.md) [W](../modules/digital_notice_board/workflows.md) [R](../modules/digital_notice_board/roles_permissions.md) [API](../modules/digital_notice_board/api_contracts.md) [AC](../modules/digital_notice_board/acceptance_criteria.md) | [notices](../../api/src/routes/notices.ts) | Publish a targeted poster and PDF. Verify reader access, expiry, archive and read reports. |
| [communication](../modules/communication/) | P0 | Partial | [S](../modules/communication/screens.md) [W](../modules/communication/workflows.md) [R](../modules/communication/roles_permissions.md) [API](../modules/communication/api_contracts.md) [AC](../modules/communication/acceptance_criteria.md) | [notifications](../../api/src/routes/notifications.ts), [templates](../../api/src/routes/templates.ts), [recipient-preferences](../../api/src/routes/recipient-preferences.ts) | Send a thread, honor preferences, retry failures and reconcile inbox badges. |
| [communication notifications](../modules/communication_notifications/) | P0 | Shared | [S](../modules/communication_notifications/screens.md) [API](../modules/communication_notifications/api_contracts.md) | [notifications](../../api/src/routes/notifications.ts) | Reconcile overlapping contracts with communication. One event produces one intended delivery per channel and device. |
| [notifications](../modules/notifications/) | P0 | Partial | [S](../modules/notifications/screens.md) [W](../modules/notifications/workflows.md) | [notifications](../../api/src/routes/notifications.ts) | Queue homework for two schools in one batch. Both receive only their own push. Tap opens homework and clears unread count. |
| [dashboards](../modules/dashboards/) | P0 | Partial | [S](../modules/dashboards/screens.md) [W](../modules/dashboards/workflows.md) [R](../modules/dashboards/roles_permissions.md) [API](../modules/dashboards/api_contracts.md) [AC](../modules/dashboards/acceptance_criteria.md) | [dashboard](../../api/src/routes/dashboard.ts) | Compare principal, teacher and parent cards to scoped attendance and homework records after updates. |
| [staff hr](../modules/staff_hr/) | P0 | Partial | [S](../modules/staff_hr/screens.md) [W](../modules/staff_hr/workflows.md) [R](../modules/staff_hr/roles_permissions.md) [API](../modules/staff_hr/api_contracts.md) [AC](../modules/staff_hr/acceptance_criteria.md) | [hr-staff](../../api/src/routes/hr-staff.ts) | Create staff, assign classes, approve leave and reconcile payroll against approved changes. |
| [fees](../modules/fees/) | P0 | [Manual collections](../modules/fees/manual-collections.md) | [S](../modules/fees/screens.md) [W](../modules/fees/workflows.md) [R](../modules/fees/roles_permissions.md) [API](../modules/fees/api_contracts.md) [AC](../modules/fees/acceptance_criteria.md) | [fees](../../api/src/routes/fees.ts) | Concession reviews, recorded refunds and manual statement checks implemented. Remaining: reminders, gateway and automated reconciliation. |
| [fees payroll](../modules/fees_payroll/) | P1 | Shared | [S](../modules/fees_payroll/screens.md) [API](../modules/fees_payroll/api_contracts.md) | [fees](../../api/src/routes/fees.ts), [hr-staff](../../api/src/routes/hr-staff.ts) | Reconcile payroll and collections with separate accounting entries and restricted salary access. |
| [exams](../modules/exams/) | P0 | [Core workflow](../modules/exams/implementation.md) | [S](../modules/exams/screens.md) [W](../modules/exams/workflows.md) [R](../modules/exams/roles_permissions.md) [API](../modules/exams/api_contracts.md) [AC](../modules/exams/acceptance_criteria.md) | Verify device delivery | Schedule assessments, enter marks, moderate and publish report cards. Parents see released results only. |
| [transport](../modules/transport/) | P1 | Partial | [S](../modules/transport/screens.md) [W](../modules/transport/workflows.md) [R](../modules/transport/roles_permissions.md) [API](../modules/transport/api_contracts.md) [AC](../modules/transport/acceptance_criteria.md) | [transport](../../api/src/routes/transport.ts) | Assign route and pickup stop. Verify boarding, guardian alerts and route changes. |
| [accounting core](../modules/accounting_core/) | P1 | Gap | [S](../modules/accounting_core/screens.md) [W](../modules/accounting_core/workflows.md) [R](../modules/accounting_core/roles_permissions.md) [API](../modules/accounting_core/api_contracts.md) [AC](../modules/accounting_core/acceptance_criteria.md) | Check scope | Accountant posts a balanced voucher, reverses it and closes the period. |
| [expense management](../modules/expense_management/) | P1 | Gap | [S](../modules/expense_management/screens.md) [W](../modules/expense_management/workflows.md) [R](../modules/expense_management/roles_permissions.md) [API](../modules/expense_management/api_contracts.md) [AC](../modules/expense_management/acceptance_criteria.md) | Check scope | Approve a purchase, record payment and reconcile the expense with the ledger. |
| [finance analytics](../modules/finance_analytics/) | P1 | Gap | [S](../modules/finance_analytics/screens.md) [W](../modules/finance_analytics/workflows.md) [R](../modules/finance_analytics/roles_permissions.md) [API](../modules/finance_analytics/api_contracts.md) [AC](../modules/finance_analytics/acceptance_criteria.md) | Check scope | Compare income, expenditure and outstanding balances to the same closed period. |
| [library](../modules/library/) | P1 | [Physical circulation](../modules/library/circulation.md), [digital reading](../modules/library/reading.md) | [S](../modules/library/screens.md) [W](../modules/library/workflows.md) [R](../modules/library/roles_permissions.md) [API](../modules/library/api_contracts.md) [AC](../modules/library/acceptance_criteria.md) | [API](../../api/src/routes/library.ts) | Title-level CSV reports and manual recommendations. Class comparisons, reading streaks and automated suggestions pending. |
| [store management](../modules/store_management/) | P1 | Gap | [S](../modules/store_management/screens.md) [W](../modules/store_management/workflows.md) [R](../modules/store_management/roles_permissions.md) [API](../modules/store_management/api_contracts.md) [AC](../modules/store_management/acceptance_criteria.md) | Check scope | Receive stock, issue items and verify closing quantities and adjustment history. |
| [visitor management](../modules/visitor_management/) | P1 | Gap | [S](../modules/visitor_management/screens.md) [W](../modules/visitor_management/workflows.md) [R](../modules/visitor_management/roles_permissions.md) [API](../modules/visitor_management/api_contracts.md) [AC](../modules/visitor_management/acceptance_criteria.md) | Check scope | Record entry, host approval and exit. Verify open visitor count. |
| [tasks](../modules/tasks/) | P1 | Gap | [S](../modules/tasks/screens.md) [W](../modules/tasks/workflows.md) | Check scope | Assign a task, escalate an overdue item and verify closure history. |
| [guru workspace](../modules/guru_workspace/) | P2 | Shared | [S](../modules/guru_workspace/screens.md) [W](../modules/guru_workspace/workflows.md) | [bot](../../api/src/routes/bot.ts) | Check role-specific suggestions and permission checks on every linked action. |
| [ai platform](../modules/ai_platform/) | P2 | Shared | See folder | [bot](../../api/src/routes/bot.ts) | Verify scoped answers and safe handling of unavailable data with synthetic fixtures. |
| [lms ai learning](../modules/lms_ai_learning/) | P2 | Gap | [S](../modules/lms_ai_learning/screens.md) [W](../modules/lms_ai_learning/workflows.md) [R](../modules/lms_ai_learning/roles_permissions.md) [API](../modules/lms_ai_learning/api_contracts.md) [AC](../modules/lms_ai_learning/acceptance_criteria.md) | Check scope | Assign content, complete a lesson and reconcile progress with teacher reports. |
| [workflows](../modules/workflows/) | P0 | Shared | See folder | Check scope | Run all five linked journeys across role changes and record failures at each handoff. |

## Screen register

Each row starts open. Check the [page contract](page_contract_template.md) for loading, empty, error, read-only, mobile and demo states. Test allowed and denied API calls separately with each relevant role, wrong campus, wrong institution and revoked access. The [shell](../../web/shell.js) lists menu alternatives, which do not establish server authorization. Inspect means no matching menu key was mapped. Check tabs, dialogs and detail actions within the owning screen.

| Screen | Area | Menu permissions (any) | Review state |
|---|---|---|---|
| [index](../../web/index.html) | authentication | Inspect | Open |
| [dev_login](../../web/dev_login.html) | authentication | Inspect | Dev only |
| [personal_settings](../../web/personal_settings.html) | authentication | profile.view, profile.manage, users.self.manage | Open |
| [forgot_password](../../web/forgot_password.html) | authentication | Inspect | Open |
| [first_login_password_change](../../web/first_login_password_change.html) | authentication | Inspect | Open |
| [demo_login](../../web/demo_login.html) | demo_mode | Inspect | Open |
| [module](../../web/module.html) | navigation | Inspect | Template |
| [users](../../web/users.html) | users_rbac | users.view, users.manage | Open |
| [roles_master](../../web/roles_master.html) | users_rbac | masters.manage, masters.view | Open |
| [rbac_matrix](../../web/rbac_matrix.html) | users_rbac | rbac.software.manage, rbac.manage | Open |
| [rbac_matrix_institution](../../web/rbac_matrix_institution.html) | users_rbac | rbac.institution.manage, rbac.manage | Open |
| [user_access_overrides](../../web/user_access_overrides.html) | users_rbac | users.override.manage, users.manage | Open |
| [access_audit](../../web/access_audit.html) | users_rbac | access.audit.view, audit.view | Open |
| [access_debug](../../web/access_debug.html) | users_rbac | access.debug.view, users.manage, rbac.manage | Open |
| [company_config](../../web/company_config.html) | software_capabilities | capability.software.manage, feature_flags.manage | Open |
| [institution_config](../../web/institution_config.html) | software_capabilities | capability.institution.manage, feature_flags.manage | Open |
| [capability_registry](../../web/capability_registry.html) | software_capabilities | capability.registry.manage, capability.software.manage | Open |
| [capability_features](../../web/capability_features.html) | software_capabilities | capability.features.manage, capability.software.manage | Open |
| [capability_dependencies](../../web/capability_dependencies.html) | software_capabilities | capability.dependencies.manage, capability.software.manage | Open |
| [institution_management](../../web/institution_management.html) | institution_management | institution.manage, institution.read | Open |
| [campus_management](../../web/campus_management.html) | institution_campus | campus.manage, campus.read | Open |
| [boards_master](../../web/boards_master.html) | master_data | masters.manage, masters.view | Open |
| [countries_master](../../web/countries_master.html) | master_data | masters.manage, masters.view | Open |
| [states_master](../../web/states_master.html) | master_data | masters.manage, masters.view | Open |
| [academic_years_master](../../web/academic_years_master.html) | master_data | masters.manage, masters.view | Open |
| [qualifications_master](../../web/qualifications_master.html) | master_data | masters.manage, masters.view | Open |
| [departments_master](../../web/departments_master.html) | master_data | masters.manage, masters.view | Open |
| [designations_master](../../web/designations_master.html) | master_data | masters.manage, masters.view | Open |
| [courses_master](../../web/courses_master.html) | academics | courses.manage, academics.manage, academics.view | Open |
| [subjects_master](../../web/subjects_master.html) | academics | subjects.manage, academics.manage, academics.view | Open |
| [class_sections](../../web/class_sections.html) | academics | Inspect | Open |
| [class_assignment_roles_institution](../../web/class_assignment_roles_institution.html) | academics | class_roles.institution.manage, academics.manage | Open |
| [class_assignment_roles_software](../../web/class_assignment_roles_software.html) | academics | class_roles.software.manage, capability.software.manage | Open |
| [students](../../web/students.html) | students | students.view, students.manage | Open |
| [attendance](../../web/attendance.html) | attendance | Inspect | Open |
| [attendance_take](../../web/attendance_take.html) | attendance | attendance.manage | Open |
| [attendance_review](../../web/attendance_review.html) | attendance | attendance.view, attendance.manage | Open |
| [attendance_leaves](../../web/attendance_leaves.html) | attendance | attendance.view, attendance.manage | Open |
| [attendance_parent](../../web/attendance_parent.html) | attendance | attendance.view, attendance.manage | Open |
| [attendance_policy](../../web/attendance_policy.html) | attendance | attendance.manage | Open |
| [attendance_reports](../../web/attendance_reports.html) | attendance | attendance.view, attendance.manage | Open |
| [attendance_corrections](../../web/attendance_corrections.html) | attendance | attendance.manage | Open |
| [attendance_compliance](../../web/attendance_compliance.html) | attendance | attendance.view, attendance.manage | Open |
| [manage_homework](../../web/manage_homework.html) | homework | homework.manage | Open |
| [homework_parent](../../web/homework_parent.html) | homework | homework.view, homework.manage | Open |
| [homework_detail](../../web/homework_detail.html) | homework | Inspect | Open |
| [homework_calendar](../../web/homework_calendar.html) | homework | Inspect | Open |
| [homework_analytics](../../web/homework_analytics.html) | homework | Inspect | Open |
| [manage_circulars](../../web/manage_circulars.html) | circulars | circular.manage | Open |
| [circulars_feed](../../web/circulars_feed.html) | circulars | circular.view, circular.manage | Open |
| [circular_detail](../../web/circular_detail.html) | circulars | circular.view, circular.manage | Open |
| [circular_compliance](../../web/circular_compliance.html) | circulars | circular.manage | Open |
| [manage_notice_board](../../web/manage_notice_board.html) | digital_notice_board | noticeboard.manage | Open |
| [notice_board](../../web/notice_board.html) | digital_notice_board | noticeboard.view, noticeboard.manage | Open |
| [notifications_communication](../../web/notifications_communication.html) | communication | communication.view, communication.send, notifications.view, notifications.manage | Open |
| [dashboard](../../web/dashboard.html) | dashboards | dashboard.view, dashboard.manage | Open |
| [staff_settings](../../web/staff_settings.html) | staff_hr | staff.view, staff.manage, hr.view, hr.manage | Open |
| [hr_settings](../../web/hr_settings.html) | staff_hr | hr.settings.manage, hr.manage | Open |
| [leave_policy](../../web/leave_policy.html) | staff_hr | leave.policy.manage, leave.manage | Open |
| [workflow_approvals](../../web/workflow_approvals.html) | staff_hr | workflow.approval.manage, leave.workflow.manage, leave.manage | Open |
| [employee_salary](../../web/employee_salary.html) | staff_hr | Inspect | Open |
| [salary_settings](../../web/salary_settings.html) | staff_hr | payroll.settings.manage, payroll.manage, payroll.view | Stub |
| [payroll_processing](../../web/payroll_processing.html) | staff_hr | payroll.process, payroll.manage | Stub |
| [fees_collections](../../web/fees_collections.html) | fees | fees.view, fees.manage, fees.plan.manage, fees.collect | Manual invoices, collections and receipts |
| [admissions](../../web/admissions.html) | students | admissions.view, admissions.manage, admissions.approve | Signed-in intake and approval |
| [student_lifecycle](../../web/student_lifecycle.html) | students | students.promote, certificates.manage | Individual moves, exits, history and certificates |
| [My Timetable](../../web/timetable.html), [Calendar](../../web/academic_calendar.html) | TIMETABLE | timetable.view | Published views |
| [Timetable](../../web/manage_timetable.html), [Calendar](../../web/manage_academic_calendar.html), [Cover](../../web/teacher_substitutions.html) | TIMETABLE | timetable.manage | Draft and publish, migration 090 |
| [transport](../../web/transport.html) | transport | transport.view, transport.manage, transport.operate | Partial |

## Coverage gaps

These are proposed work items to reconcile with [requirements](../../req/) before creating new modules. Each needs an owner and an agreed acceptance test.

| Priority | Missing or incomplete journey | Integration and expected result |
|---|---|---|
| P0 | Admissions and student profile | Enquiry, seat reservation, verification, admission, import and guardian access share a single enrollment ID. |
| P0 | Calendar, timetable and substitutions | Implemented; verify live role switching, attendance and notification delivery per scenario 03. |
| P0 | Promotion, exit and certificates | Clear dues, preserve results, close enrollment and issue verifiable documents. |
| P0 | Mobile delivery | Android registration, login change, logout, revoked token and device taps tested. iOS needs push registration and tap handling. |
| P0 | Offline and recovery | Attendance, homework drafts, student lookup and message drafts survive restart. Test conflicts, sync retries and restore from backup. |
| P0 | Production readiness | Verify tenant routing, audit history, monitoring, scoped exports and dashboard freshness. Measure API P95 under 2 s and attendance feedback under 500 ms. |
| P1 | Parent engagement and student development | PTM booking, feedback, grievances, behavior, sports and achievements reach only authorized participants. |
| P1 | Safety and welfare | Verify authorized pickup, emergency contact escalation, health records, hostel allocation and visitor exit. |
| P1 | Procurement and assets | Approved purchase orders update stock, vendor payable and asset custody once. |
| P1 | Compliance | Generate board-specific registers and reproduce prior-year submissions. |
| P1 | Platform operations | Verify school branding, subscription changes, usage limits, provisioning, support access and data export on exit. |
| P2 | Alumni and public portal | Separate public content and opt-in alumni contact from active student access. |

### Notification pilot

Start with [homework publication](../../api/src/services/homework-service.ts), the [delivery queue](../../api/src/services/notifications-service.ts), [worker](../../api/scripts/notifications-queue-worker.ts), [provider](../../api/src/services/notification-providers-service.ts) and [Android app](../../android/README.md).

- [ ] Fix token lookup using only the first institution in a batch. Check both queue outcomes and actual recipients.
- [ ] Configure Firebase for a test build and a live test sender. Record provider acceptance and device receipt separately. Mock success cannot close this check.
- [ ] Publish once, edit, retry and simulate an invalid token. Confirm preferences, bounded retries, no duplicate alerts and no sensitive details on the lock screen.
- [ ] Test foreground, background and cold start. Confirm the correct assignment opens after authentication, the thread is marked read and badges refresh.
- [ ] Repeat for circular publication, reminders and notice publication. Verify audience exclusions and expired content independently.

## Evidence log

Copy a row per criterion or screen action. Record Pass, Fail or Blocked, the tested build, role, synthetic school and campus, expected and observed result and a redacted evidence link. Keep ownership and dates current. Close a module only after its applicable criteria and linked journeys pass. Record a reason for any excluded criterion.

| ID | Screen or criterion | Owner | Build and date | Role and scope | Expected | Observed | Result | Evidence or issue |
|---|---|---|---|---|---|---|---|---|
| ACCESS-01 | Global disable | Unassigned | Local tests | School and campus enabled | Global off wins | Policy tests passed | Live test pending | [Tests](../../api/tests/access.test.ts) |
| PUSH-01 | Mixed-school batch | Unassigned | Pending | Parents in A and B | Each receives own alert | First institution used for lookup in source | Blocked | [Token lookup](../../api/src/services/notifications-service.ts#L1247) |

When adding a screen or module, add its row in the same change. Update the baseline after checking source and keep runtime results in the log.
