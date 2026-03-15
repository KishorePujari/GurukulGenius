# Institution & Campus — API Contracts

Base: `/v1/institution`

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
