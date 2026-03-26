# Students Module — Technical Spec

## Backend surface

Current routes:
- `students.ts`
  - list/lookups/upsert/archive/restore/sensitive

Planned extensions:
- field policy APIs (`software`, `institution`, `board`, `effective`)
- promotion / transfer / TC APIs
- import job APIs
- behavior / documents / health scoped APIs

## Schema

Current schema baseline:
- `038_student_management_schema.sql`
- demo seed support (`041`, `052`)

Planned schema:
- field policy tables (software/institution/board/audit)
- lifecycle/import job tables if not already present

## Security

- sensitive fields masked + encrypted at rest
- reason-based sensitive reads
- sensitive access audit logging
- strict tenant scope on every student query

## UI behavior contracts

- if only one institution is available, auto-select and hide institution selector
- field rendering in create/edit must come from effective field policy
- policy precedence: software -> institution -> board
