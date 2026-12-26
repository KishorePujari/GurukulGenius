# Institution & Campus — API Contracts

Base: `/v1/institution`

Campus upsert: omitted boardIds preserves mappings, null inherits institution
boards, [] explicitly selects none. A list must contain distinct enabled
institution board IDs. Omit courseSections when only editing campus details.
GET /v1/academics/sections returns sectionCode, sectionTitle, sectionName
(display label), capacity and occupied (including reservations).
POST /v1/academics/sections/upsert accepts optional details {code, name,
displayName, capacity}. Omit details to preserve metadata. Supplying details
replaces it, with omitted capacity clearing the limit.

## Institution APIs
- `GET /institutions` (filters: search/page/pageSize/isActive)
- `POST /institutions/upsert`
- `PATCH /institutions/status`
- `POST /institutions/logo/upload`

## Campus APIs
- POST /campuses/postal: campus managers only. Send institutionId and a
  six-digit Indian pin. Returns places [{city,district,state}] or an empty
  list. Local directory only, advisory values. Rebuild from india-pincode
  2.5.9 with api/scripts/build-pin-index.mjs and the npm archive.
- Campus upsert accepts district (omit to preserve, empty to clear) and
  generates a code on create if omitted. GET /campuses includes primaryCampus
  contact defaults only for managers of that institution.
- `GET /campuses` (filters: institutionId/search/page/pageSize/isActive)
- `POST /campuses/upsert`
- `PATCH /campuses/status`
- `GET /campuses/course-structure`

## Academic year APIs
- `GET /academic-years`
- `POST /academic-years/upsert`
- `POST /academic-years/set-current`

## Validation
- UUID validation for institution/campus IDs.
- Token required for all protected operations.
