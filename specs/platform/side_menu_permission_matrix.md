# Side Menu Permission Matrix

**Locked rule:** Platform Settings and all descendants require a live server session
and an active `COMPANY_CEO` or `COMPANY_ASSOCIATE` role, in addition to applicable
permissions. No offline access or queued changes. See [Platform Settings](../modules/platform_settings/technical_spec.md).

This matrix is the source of truth for:
- Side menu placement
- Permission needed to show page
- HTML page mapping
- Current implementation availability status

## Enforcement rule (applies to all rows)
A page/menu is considered available only if all checks pass:
1. Software capability enabled
2. Institution capability override enabled
3. Role permission granted
4. User override not revoked (or explicitly granted if supported)
5. Tenant/campus scope valid for current user context

---

## Matrix

| Side Menu Option (Root / Group -> Item) | Permission | HTML Page Name | Available or Not |
|---|---|---|---|
| Root -> Home | `dashboard.view` | `dashboard.html` | Available |
| Root -> Homework (View) | `homework.view` | `homework_parent.html` | Available |
| Root -> Circulars (Feed) | `circular.view` or `notice.view` | `circulars_feed.html` | Available |
| Operations -> Attendance -> Take Attendance | `attendance.mark` | `attendance_take.html` | Available |
| Operations -> Attendance -> Attendance Review | `attendance.review` | `attendance_review.html` | Available |
| Insights -> Attendance Compliance | `attendance.compliance.view` | `attendance_compliance.html` | Available |
| Insights -> Attendance Reports | `attendance.reports.view` | `attendance_reports.html` | Available |
| Insights -> Attendance Corrections | `attendance.corrections.manage` | `attendance_corrections.html` | Available |
| Operations -> Manage Homework | `homework.create` or `homework.manage` | `manage_homework.html` | Available |
| Operations -> Homework Calendar | `homework.view` | `homework_calendar.html` | Available |
| Operations -> Homework Analytics | `homework.analytics.view` | `homework_analytics.html` | Available |
| Operations -> Manage Circulars | `circular.create` or `circular.manage` | `manage_circulars.html` | Available |
| Insights -> Circular Compliance | `circular.compliance.view` | `circular_compliance.html` | Available |
| Settings -> Access Control -> Users | `users.view` | `users.html` | Available |
| Settings -> Access Control -> User Overrides | `user_overrides.manage` | `user_overrides.html` | Available |
| Settings -> Access Control -> Role Access (Institution) | `rbac.institution.manage` | `rbac_institution_matrix.html` | Available |
| Settings -> Access Control -> Class Roles (Institution) | `class_roles.institution.manage` | `class_roles_institution.html` | Available |
| Settings -> Access Control -> Access Audit | `audit.view` | `access_audit.html` | Available |
| Settings -> Access Control -> Access Debug | `access.debug.view` | `access_debug.html` | Available |
| My Space -> Personal Settings | `profile.manage` | `personal_settings.html` | Available |
| Settings -> Student Registration Designer | SUPER_ADMIN + `students.manage` + STUDENT_MANAGEMENT | `registration_designer.html` | Online school configuration |
| Platform Settings -> Software Capabilities | `capability.software.manage` | `company_config.html` | Available |
| Platform Settings -> Student Registration Templates | `students.manage` + STUDENT_MANAGEMENT | `registration_templates.html` | Online preview |
| Platform Settings -> Institution Overrides | `capability.institution.manage` | `institution_config.html` | Available |
| Platform Settings -> Capability Registry | `capability.registry.manage` | `capability_registry.html` | Available |
| Platform Settings -> Capability Features | `capability.features.manage` | `capability_features.html` | Available |
| Platform Settings -> Capability Dependencies | `capability.dependencies.manage` | `capability_dependencies.html` | Available |
| Platform Settings -> Role Access (Software) | `rbac.software.manage` | `rbac_matrix.html` | Available |
| Platform Settings -> Institution Mgmt | `institution.manage` | `institution_management.html` | Available |
| Platform Settings -> Campus Mgmt | `campus.manage` | `campus_management.html` | Available |
| Platform Settings -> Master Data -> Boards | `masters.boards.manage` | `boards_master.html` | Available |
| Platform Settings -> Master Data -> Countries | `masters.countries.manage` | `countries_master.html` | Available |
| Platform Settings -> Master Data -> States | `masters.states.manage` | `states_master.html` | Available |
| Platform Settings -> Master Data -> Academic Years | `masters.academic_years.manage` | `academic_years_master.html` | Available |
| Platform Settings -> Master Data -> Courses | `masters.courses.manage` | `courses_master.html` | Available |
| Platform Settings -> Master Data -> Subjects | `masters.subjects.manage` | `subjects_master.html` | Available |
| Platform Settings -> Master Data -> Qualifications | `masters.qualifications.manage` | `qualifications_master.html` | Available |
| Platform Settings -> Master Data -> Departments | `masters.departments.manage` | `departments_master.html` | Available |
| Platform Settings -> Master Data -> Designations | `masters.designations.manage` | `designations_master.html` | Available |
| Platform Settings -> Master Data -> Roles | `masters.roles.manage` | `roles_master.html` | Available |

---

## Notes
- `Available` means page exists and routing/menu wiring is expected to work.
- If a page exists but feature-level actions are still incomplete, track those in module-level specs (`specs/modules/<module>/`).
- For each new module/page, this file must be updated together with capability + RBAC onboarding.
