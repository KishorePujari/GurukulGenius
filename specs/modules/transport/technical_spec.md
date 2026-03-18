# Transport Module Technical Spec

## Backend Surface

Recommended route:
- transport.ts

Service areas:
- vehicle management
- route and stop management
- driver/attendant assignments
- student transport mappings
- trip execution
- boarding/deboarding
- compliance tracking
- live fleet status
- parent transport summary
- alerts and incidents

## Technical Rules

- all transport entities must be institution scoped
- campus scoping required where route/vehicle ownership is campus-specific
- only active and compliant driver/vehicle assignments should be eligible for trip execution where strict mode is enabled
- compliance alerts must be schedulable and reminder-driven
- live fleet map must only expose authorized institution data
- boarding/deboarding must preserve immutable event history

## Compliance Tracking Coverage

Document expiry tracking must support at minimum:
- driving license
- pollution certificate
- fitness certificate
- insurance
- permit
- registration certificate

Reminder windows should be configurable:
- 30 days
- 15 days
- 7 days
- expired

## Performance Notes

- live fleet map should use optimized location polling / event feed
- route and trip screens should use indexed campus/route/vehicle filters
- compliance dashboard should use summary/cache where beneficial
- trip history and boarding logs must be paginated