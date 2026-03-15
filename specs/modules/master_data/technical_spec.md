# Master Data Module — Technical Spec

## Backend surface
- Route: `masters.ts`
- Shared lookups consumed across staff/student/institution/attendance screens.

## Schema track
- Migrations `016` onward include multiple master catalogs.
- Countries/states modeled as DB-driven catalogs.

## Constraints
- Validation at API boundary for type/list requests.
- Scope restrictions for institution-level catalogs where applicable.
