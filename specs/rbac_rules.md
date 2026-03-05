# RBAC Rules

## Enforcement Model
- Role permissions (`rbac_role_permissions`) are base access.
- Institution role overrides (`rbac_institution_role_permissions`) can allow/revoke role permissions per institution.
- User overrides (`auth_account_permission_overrides`) can allow/revoke per account (+ institution scope when set).

## Effective Access
1. Resolve active profile role(s).
2. Apply role permissions.
3. Apply institution role overrides.
4. Apply user overrides.
5. Apply feature flag gating.

## Communication & Notification Permissions
- `communication.view`: inbox/thread read.
- `communication.send`: create communication thread/message.
- `communication.reminder.manage`: create/update reminder rules and run reminders.
- `communication.sos.send`: trigger urgent SOS alerts.
- `notifications.manage`: policy-level admin control.

## Role Boundaries (Current Intent)
- Company scope roles: `COMPANY_CEO`, `COMPANY_ASSOCIATE` -> full cross-institution visibility.
- Institution high roles: `CHAIRMAN_FOUNDER`, `SUPER_ADMIN`, `CAMPUS_ADMIN` -> institution-level manage.
- Teachers/parents/students/front desk -> limited by assigned permissions.

## UI Rules
- Unauthorized pages should redirect to dashboard/landing.
- Read-only users can view but mutate actions must be dithered/disabled.
- Any action blocked by RBAC should show explicit reason.
