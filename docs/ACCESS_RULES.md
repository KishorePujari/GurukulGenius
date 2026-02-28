# Access Rules (Authoritative Notes)

Updated on: 2026-02-28

## Institution Profile
- Screen/module: Institution Management / Institution Profile
- Allowed roles:
  - `COMPANY_CEO`
  - `COMPANY_ASSOCIATE`
- Not allowed:
  - Institution-side roles (`CHAIRMAN_FOUNDER`, `SUPER_ADMIN`, `CAMPUS_ADMIN`, etc.) cannot onboard/manage institutions.

## Campus Profile
- Screen/module: Campus Management / Campus Profile
- Allowed roles:
  - `CHAIRMAN_FOUNDER`
  - `SUPER_ADMIN`
  - Company roles (`COMPANY_CEO`, `COMPANY_ASSOCIATE`) for provider-level support.
- Not allowed:
  - `CAMPUS_ADMIN` and other non-listed roles cannot manage campus profile via this module.

## Implementation Note
- Enforced in both:
  - UI navigation gating (`web/shell.js`)
  - Backend authorization checks (`api/src/services/institution-service.ts`)

## Boards Master
- Screen/module: Boards Master
- Scope:
  - Software-level global board catalog (`product_boards`).
  - Institution does not create board definitions.
- Allowed to manage:
  - `COMPANY_CEO`
  - `COMPANY_ASSOCIATE`
- Institution usage:
  - Institutions enable/disable available boards from Institution Management profile.
