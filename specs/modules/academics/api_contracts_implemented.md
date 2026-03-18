# Academics — API Contracts

Base: `/v1/academics`

## Sections and assignments
- `GET /sections`
- `POST /sections/upsert`
- `GET /teacher-candidates`
- `GET /section-assignments`
- `POST /section-assignments/upsert`
- `GET /section-assignments/composer`
- `POST /section-assignments/composer/upsert`

## Course mappings
- `GET /course-subject-mappings`
- `POST /course-subject-mappings/upsert`
- `GET /course-attendance-policy-mappings`
- `POST /course-attendance-policy-mappings/upsert`
- `GET /section-attendance-policy-mappings`
- `POST /section-attendance-policy-mappings/upsert`

## Assignment role catalogs
- `GET /section-assignment-roles/software`
- `POST /section-assignment-roles/software/upsert`
- `GET /section-assignment-roles/institution`
- `POST /section-assignment-roles/institution/upsert`
