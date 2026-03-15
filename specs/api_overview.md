# API Overview (Current Route Surface)

Base path: `/v1`

## Route groups currently implemented
- `auth.ts`
- `academics.ts`
- `attendance.ts`
- `institution.ts`
- `masters.ts`
- `students.ts`
- `hr-staff.ts`
- `notifications.ts`
- `templates.ts`
- `recipient-preferences.ts`
- `dashboard.ts`
- `fees.ts`
- `transport.ts`
- `security.ts`
- `support.ts`
- `bot.ts`

## Common backend expectations
- Token required for protected operations.
- Input validation at route boundary.
- Tenant/RBAC checks in services.
- Paginated list APIs for large tables.
- Context-safe filtering by institution/campus.

## Integration notes
- Notification and communication APIs include template/recipient-preference/reporting capabilities.
- Attendance APIs include policies, sessions, leaves, corrections, compliance, and reports.
- Master APIs provide catalog CRUD and lookup data used across forms.
