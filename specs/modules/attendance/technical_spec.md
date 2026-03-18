# Attendance Module Technical Spec

## Backend Routes / Services

Route:
- attendance.ts

Services:
- attendance-service.ts

Service responsibilities include:
- policies
- effective policy resolution
- sessions
- leave requests
- corrections
- compliance
- reports
- ward summary

## Schema Track / Migration References

- 049 attendance core
- 050 policy mapping / advanced fields
- 051 policy mapping / advanced fields
- 053 attendance capabilities mapping
- 055 leave attachments
- 056 advanced policy fields
- 057 advanced policy fields
- 058 correction requests

## Enforcement

- tenant and role checks on all policy, session, report, leave, correction, and parent summary endpoints
- course/section and academic-year scoped operations
- review/edit workflows must respect policy lock rules
- audit required for corrections and sensitive attendance edits

## Implementation Notes

- keep policy resolution centralized in service layer
- use summary/cache support for heavy reports/compliance pages
- separate review matrix loading from mutation endpoints
- ensure parent/ward endpoints expose only permitted ward scope