# DB Bootstrap Plan (What to Create First)

Use this order for initial database setup.

## Phase 1: Foundation (must create first)
1. `institutions`
2. `campuses`
3. `auth_accounts`
4. `auth_profiles`
5. `auth_sessions`
6. `auth_otps`
7. `roles`
8. `rbac_permissions`
9. `rbac_role_permissions`
10. `auth_profile_roles`
11. `feature_flags`
12. `auth_account_permission_overrides`
13. `audit_logs`

Migration file:
- `sql/migrations/000_core_foundation.sql`

## Phase 2: Core business modules
- Masters: boards/departments/courses/subjects/academic_year/sections
- Students: admissions, lifecycle, health, behavior
- Academics: attendance, timetable, exams
- Fees: components, invoices, payments, reminders
- HR/Payroll: staff profiles, payroll runs, payslips
- Notifications: policies, delivery, retry/dead-letter
- Transport: routes, tracking, alerts

## Why this order
- Login, role resolution, feature toggles, and audit are prerequisites for all screens.
- All module tables depend on institution/campus/account/profile context.
