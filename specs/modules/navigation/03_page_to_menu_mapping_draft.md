# Page to Menu Mapping Draft

Status: **Draft**

Purpose: Single source of truth for where each page lives in navigation.

---

## A. Platform Settings pages

| Page | Route/File | Main Heading | Parent | Child Label |
|---|---|---|---|---|
| Software Capabilities | `company_config.html` | Platform Settings | - | Software Capabilities |
| Institution Management | `institution_management.html` | Platform Settings | - | Institution Mgmt |
| Campus Management | `campus_management.html` | Platform Settings | - | Campus Mgmt |
| Institution Overrides | `institution_config.html` | Platform Settings | - | Institution Overrides |
| Class Roles (Software) | `class_roles_software.html` | Platform Settings | - | Class Roles (Software) |
| Boards | `boards_master.html` | Platform Settings | Master Data | Boards |
| Countries | `countries_master.html` | Platform Settings | Master Data | Countries |
| States | `states_master.html` | Platform Settings | Master Data | States |
| Academic Years | `academic_years_master.html` | Platform Settings | Master Data | Academic Years |
| Qualifications | `qualifications_master.html` | Platform Settings | Master Data | Qualifications |
| Departments | `departments_master.html` | Platform Settings | Master Data | Departments |
| Designations | `designations_master.html` | Platform Settings | Master Data | Designations |
| Roles | `roles_master.html` | Platform Settings | Master Data | Roles |

---

## B. Settings pages

| Page | Route/File | Main Heading | Parent | Child Label |
|---|---|---|---|---|
| Students | `students.html` | Settings | - | Students |
| Student Profile | `student_profile.html` | Settings | Students | Student Profile |
| Staff Management | `staff_management.html` | Settings | - | Staff Management |
| HR Settings | `staff_settings.html` | Settings | - | HR Settings |
| Users | `users.html` | Settings | - | Users |
| User Overrides | `user_overrides.html` | Settings | - | User Overrides |
| RBAC Matrix (Institution) | `rbac_matrix_institution.html` | Settings | - | Role Access (RBAC) |
| Courses | `courses_master.html` | Settings | - | Courses |
| Subjects | `subjects_master.html` | Settings | - | Subjects |
| Attendance Policy | `attendance_policy.html` | Settings | - | Attendance Policy |
| Leave Policy | `leave_policy.html` | Settings | - | Leave Policy |

---

## C. Insights pages

| Page | Route/File | Main Heading | Parent | Child Label |
|---|---|---|---|---|
| Dashboard | `dashboard.html` | Insights | - | Dashboard |
| Attendance Review | `attendance_review.html` | Insights | Attendance | Attendance Review |
| Attendance Compliance | `attendance_compliance.html` | Insights | Attendance | Attendance Compliance |
| Access Audit | `access_audit.html` | Insights | Security | Access Audit |

---

## D. My Space pages

| Page | Route/File | Main Heading | Parent | Child Label |
|---|---|---|---|---|
| Home | `dashboard.html` | My Space | - | Home |
| Tasks | `tasks.html` | My Space | - | Tasks |
| Notifications | `notifications.html` | My Space | - | Notifications |
| Profile | `personal_settings.html` | My Space | - | Profile |
| Guru Assistant | `guru.html` (or floating launcher) | My Space | - | GURU |

---

## E. Rules

1. If a role has only one institution in context:
   - hide institution selector in filters
   - keep institution id in background for API requests
2. If capability is disabled at product/institution level:
   - hide related menu and screen entry points
3. Homework menu permission rules:
   - show `Homework` only when `homework.view` is present in effective permissions
   - show `Manage Homework` only when one of `homework.create` / `homework.evaluate` / `homework.manage` is present
4. Parent rows show caret only if they have children.
5. Leaf pages never show caret.

---

## F. Final review checklist

- [ ] Every mapped page exists
- [ ] No duplicate child labels in same parent
- [ ] Route/file names validated
- [ ] Matches role visibility matrix
