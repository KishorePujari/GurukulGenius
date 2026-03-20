# Current Stage Reference (March 2026)

## Completed Foundations
- Auth with role-profile context switch.
- Institution/campus management baseline.
- Master data screens and APIs (boards/countries/states/courses/subjects/departments/designations/qualifications/academic years/roles).
- Staff management (normalized schema + wizard + gallery/table list + profile media uploads).
- Student management (normalized schema + sensitive access audit).
- Class/section assignments with class teacher/coordinator mapping.
- Access control stack (capabilities, role matrix, overrides, feature flags).

## In Progress
- Software capability module contract alignment (`/v1/software-capabilities` target surface).
- Dependency validation + core capability protection for toggle flows.
- Dedicated capability audit/report pages.
- Capability sub-feature catalog UI (registry + feature matrix).
- Communication system (compose/inbox/reminders/SOS).
- Notification queue runner and channel connectors.
- Mobile/tablet UX hardening across module pages.

## Immediate Next Priority
1. Finish notification worker (PUSH + in-app state transitions + retry handling).
2. Complete communication page validation + role-specific visibility.
3. Integrate homework/circular posting screens with communication API.
4. Add tasks tab integration from reminder/SOS workflows.

## Cross-Cutting Constraints
- Multi-tenant strict filtering.
- RBAC enforced in UI and API.
- Sensitive fields encrypted/masked + audited.
- No hardcoded institution/company config.
