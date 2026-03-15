# Students Module — Technical Spec

## Backend surface
- Route: `students.ts`
- Related: attendance routes for student-linked attendance data

## Schema
- Student normalized schema from `038` onwards.
- Demo student seed support (`041`, `052`).

## Security
- Sensitive fields protected by masking + access logging conventions.
- Tenant scope strict for all student list/detail requests.
