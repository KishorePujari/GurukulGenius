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
