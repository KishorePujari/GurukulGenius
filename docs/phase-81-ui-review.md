# Phase 81: screen review

111 HTML entry points, including two redirects checked at their destinations.
All 888 Chrome states passed the automated checks. Each 4/4 covers Classic Light,
Classic Dark, Wow Light and Wow Dark. Mobile is 390 x 844; desktop is 1366 x 900.

Run `npm --prefix api run test:pages` with Chrome and the API dev dependencies installed.
The JSON result lists selectors, errors and manual review rules per state. Requests
are intercepted locally. Profiles use broad synthetic permissions, mostly empty
responses and a simulated native bridge for Sync Center. This is not a role or
tenant authorization test. The initial load checks saved Wow Dark, then changes
the body theme attributes for each combination with reduced motion enabled.

The checks cover unexpected redirects, page exceptions, missing content/headings,
document overflow, clipped navigation and axe-core WCAG A/AA rules through 2.2.
No sampled enabled form controls or links measured below 24px in both dimensions.
That measurement alone does not establish touch usability.

## Findings and follow-up

The follow-up dark-mode pass uses `npm run test:ui` from `api/` for additional
populated fixtures outside the entry-view counts. It checks Classic and Wow in
the dashboard editor, profile preferences, homework form, error dialog and
attendance at both widths, plus a multi-select circular at phone width.
Attendance checks cover an empty section, roster reload, bulk marking and
changing one desktop row. Theme-specific labels, opaque dialogs and written
attendance states address problems not apparent on the empty entry screens.
These tests use synthetic data, not school records.

- Attendance Reports and Capability Dependencies had page initialization problems. Both now render in the fixture.
- Form controls across administration, attendance and communication lacked accessible names. Labels were added. Check wording with a screen reader in populated forms.
- Shared navigation and dialogs gained keyboard handling. The separate `test:ui` suite exercises skip navigation, arrow keys, the homework dialog and selected workflows at both widths.
- Visual spot checks included mobile dashboard, login, Take Attendance and Notice Board. Shorter mobile tabs and stronger dark footer and placeholder contrast address issues missed by automation.
- Manual column: C = contrast uncertain (including gradients), T = verify header relationships with populated tables, A = check ARIA attribute support. These are incomplete axe checks, not confirmed violations. A dash means no incomplete rules returned.
- Before sign-off, test TalkBack and VoiceOver on physical devices, zoom and large text, landscape, on-screen keyboards, long localized names, validation and network failures, and populated dialogs with actual restricted roles. This review is not a WCAG certification or a manual walkthrough of every workflow.

## Entry views

| Screen | Fixture | Mobile | Desktop | Manual |
| --- | --- | --- | --- | --- |
| [academic_calendar.html](../web/academic_calendar.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [academic_planning.html](../web/academic_planning.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [academic_years_master.html](../web/academic_years_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [access_audit.html](../web/access_audit.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [access_debug.html](../web/access_debug.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [accreditation.html](../web/accreditation.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [activate_admin.html](../web/activate_admin.html) | Standalone | 4/4 | 4/4 | - |
| [activate_user.html](../web/activate_user.html) | Standalone | 4/4 | 4/4 | - |
| [admissions.html](../web/admissions.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [alumni.html](../web/alumni.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [apply.html](../web/apply.html) | Standalone | 4/4 | 4/4 | C |
| [attendance.html](../web/attendance.html) | COMPANY_CEO | 4/4 | 4/4 | C, T |
| [attendance_compliance.html](../web/attendance_compliance.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [attendance_corrections.html](../web/attendance_corrections.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [attendance_leaves.html](../web/attendance_leaves.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [attendance_parent.html](../web/attendance_parent.html) | PARENT | 4/4 | 4/4 | C |
| [attendance_policy.html](../web/attendance_policy.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [attendance_reports.html](../web/attendance_reports.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [attendance_review.html](../web/attendance_review.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [attendance_take.html](../web/attendance_take.html) | TEACHER | 4/4 | 4/4 | C |
| [boards_master.html](../web/boards_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [campus_management.html](../web/campus_management.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [capability_dependencies.html](../web/capability_dependencies.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [capability_features.html](../web/capability_features.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [capability_registry.html](../web/capability_registry.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [circular_compliance.html](../web/circular_compliance.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [circular_detail.html](../web/circular_detail.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [circulars_feed.html](../web/circulars_feed.html) | PARENT | 4/4 | 4/4 | C |
| [class_assignment_roles_institution.html](../web/class_assignment_roles_institution.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [class_assignment_roles_software.html](../web/class_assignment_roles_software.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [class_sections.html](../web/class_sections.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [company_config.html](../web/company_config.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [countries_master.html](../web/countries_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [courses_master.html](../web/courses_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [dashboard.html](../web/dashboard.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [demo_login.html](../web/demo_login.html) | Standalone | 4/4 | 4/4 | C |
| [departments_master.html](../web/departments_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [designations_master.html](../web/designations_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [dev_login.html](../web/dev_login.html) | Standalone | 4/4 | 4/4 | C, T |
| [donate.html](../web/donate.html) | Standalone | 4/4 | 4/4 | C |
| [employee_salary.html](../web/employee_salary.html) to staff_settings.html | COMPANY_CEO | 4/4 | 4/4 | C |
| [exam_reports.html](../web/exam_reports.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [exams_dashboard.html](../web/exams_dashboard.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [executive.html](../web/executive.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [expense_books.html](../web/expense_books.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [facilities.html](../web/facilities.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [fees_collections.html](../web/fees_collections.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [finance_dashboard.html](../web/finance_dashboard.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [first_login_password_change.html](../web/first_login_password_change.html) | Standalone | 4/4 | 4/4 | C |
| [fixed_assets.html](../web/fixed_assets.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [forgot_password.html](../web/forgot_password.html) | Standalone | 4/4 | 4/4 | C |
| [giving.html](../web/giving.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [governance.html](../web/governance.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [homework_analytics.html](../web/homework_analytics.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [homework_calendar.html](../web/homework_calendar.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [homework_detail.html](../web/homework_detail.html) | PARENT | 4/4 | 4/4 | C, T |
| [homework_parent.html](../web/homework_parent.html) | PARENT | 4/4 | 4/4 | C |
| [hostel.html](../web/hostel.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [hr_settings.html](../web/hr_settings.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [index.html](../web/index.html) | Standalone | 4/4 | 4/4 | A, C |
| [institution_config.html](../web/institution_config.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [institution_management.html](../web/institution_management.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [invitations.html](../web/invitations.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [leave_policy.html](../web/leave_policy.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [library.html](../web/library.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [licenses.html](../web/licenses.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [lms.html](../web/lms.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [manage_academic_calendar.html](../web/manage_academic_calendar.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [manage_circulars.html](../web/manage_circulars.html) | COMPANY_CEO | 4/4 | 4/4 | C, T |
| [manage_exams.html](../web/manage_exams.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [manage_homework.html](../web/manage_homework.html) | TEACHER | 4/4 | 4/4 | C |
| [manage_library.html](../web/manage_library.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [manage_notice_board.html](../web/manage_notice_board.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [manage_timetable.html](../web/manage_timetable.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [marks_entry.html](../web/marks_entry.html) | TEACHER | 4/4 | 4/4 | C |
| [module.html](../web/module.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [my_payslips.html](../web/my_payslips.html) | TEACHER | 4/4 | 4/4 | C |
| [notice_board.html](../web/notice_board.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [notifications_communication.html](../web/notifications_communication.html) | COMPANY_CEO | 4/4 | 4/4 | C, T |
| [onboarding.html](../web/onboarding.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [payment_accounts.html](../web/payment_accounts.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [payroll_processing.html](../web/payroll_processing.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [personal_settings.html](../web/personal_settings.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [platform_health.html](../web/platform_health.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [procurement.html](../web/procurement.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [qualifications_master.html](../web/qualifications_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [rbac_matrix.html](../web/rbac_matrix.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [rbac_matrix_institution.html](../web/rbac_matrix_institution.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [readiness.html](../web/readiness.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [roles_master.html](../web/roles_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [salary_settings.html](../web/salary_settings.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [school_health.html](../web/school_health.html) | HEALTH_OFFICER | 4/4 | 4/4 | C |
| [school_store.html](../web/school_store.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [server_routing.html](../web/server_routing.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [staff_attendance.html](../web/staff_attendance.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [staff_settings.html](../web/staff_settings.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [states_master.html](../web/states_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [student_lifecycle.html](../web/student_lifecycle.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [students.html](../web/students.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [subjects_master.html](../web/subjects_master.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [support.html](../web/support.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [surveys.html](../web/surveys.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [sync_center.html](../web/sync_center.html) | TEACHER | 4/4 | 4/4 | C |
| [teacher_substitutions.html](../web/teacher_substitutions.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [timetable.html](../web/timetable.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [timetable_exams.html](../web/timetable_exams.html) to timetable.html | COMPANY_CEO | 4/4 | 4/4 | C |
| [transport.html](../web/transport.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [user_access_overrides.html](../web/user_access_overrides.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [users.html](../web/users.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [visitor.html](../web/visitor.html) | COMPANY_CEO | 4/4 | 4/4 | C |
| [workflow_approvals.html](../web/workflow_approvals.html) | COMPANY_CEO | 4/4 | 4/4 | C |
