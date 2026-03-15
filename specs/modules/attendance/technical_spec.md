# Attendance Module — Technical Spec

## Backend routes/services
- Route: `attendance.ts`
- Services: `attendance-service.ts` (policies, sessions, leaves, compliance, reports, corrections)

## Schema track
- `049` attendance core
- `050`, `051`, `056`, `057` policy mapping/advanced fields
- `055` leave attachments
- `058` correction requests
- `053` attendance capabilities mapping

## Enforcement
- Tenant and role checks in all report/session endpoints.
- Course-section and academic-year scoped operations.
- Support for review/edit workflows post marking.
