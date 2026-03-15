# Platform Settings — API Contracts

## Institution/Campus base
Base: `/v1/institution`

### Endpoints
- `GET /`
- `GET /institutions`
- `POST /institutions/upsert`
- `POST /institutions/logo/upload`
- `PATCH /institutions/status`
- `GET /campuses`
- `POST /campuses/upsert`
- `PATCH /campuses/status`
- `GET /campuses/course-structure`
- `GET /academic-years`
- `POST /academic-years/upsert`
- `POST /academic-years/set-current`

## Class assignment roles (software)
Base: `/v1/academics`
- `GET /section-assignment-roles/software`
- `POST /section-assignment-roles/software/upsert`

## RBAC notes
- Company roles are primary operators for platform-level setup.
