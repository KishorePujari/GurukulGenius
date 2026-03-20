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

## Capability controls
Base: `/v1/security` (current) and `/v1/software-capabilities` (target)
- `GET /capabilities`
- `PUT /capabilities/software`
- `PUT /capabilities/institution`
- `GET /rbac/matrix`
- `PUT /rbac/role-permission`
- `PUT /rbac/role-permission/reset`
- `GET /users/overrides`
- `PUT /users/overrides`

## RBAC notes
- Company roles are primary operators for platform-level setup.
