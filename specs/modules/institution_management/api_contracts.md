# Institution Management API Contracts

Base path:
`/v1`

---

## Institutions

### GET /v1/institutions
List institutions visible to user.

Supports:
- pagination
- status filter
- type filter
- board filter

### POST /v1/institutions
Create institution.

### GET /v1/institutions/{id}
Get institution details.

### PUT /v1/institutions/{id}
Update institution details.

### PATCH /v1/institutions/{id}/status
Activate/deactivate institution.

---

## Institution Boards

### GET /v1/institutions/{id}/boards
List enabled boards for institution.

### PUT /v1/institutions/{id}/boards
Replace/update institution board mappings.

---

## Branding

### GET /v1/institutions/{id}/branding
Get branding config.

### PUT /v1/institutions/{id}/branding
Update branding config.

---

## Campuses

### GET /v1/campuses
List campuses visible to user.

Filters:
- institution_id
- status
- campus_admin_user_id

### POST /v1/campuses
Create campus.

### GET /v1/campuses/{id}
Get campus details.

### PUT /v1/campuses/{id}
Update campus details.

### PATCH /v1/campuses/{id}/status
Activate/deactivate campus.

---

## Academic Years

### GET /v1/academic-years
List academic years by institution.

### POST /v1/academic-years
Create academic year.

### GET /v1/academic-years/{id}
Get academic year detail.

### PUT /v1/academic-years/{id}
Update academic year.

### PATCH /v1/academic-years/{id}/activate
Set academic year active.

### PATCH /v1/academic-years/{id}/close
Close academic year.

---

## Programs / Courses

### GET /v1/programs
List programs.

Filters:
- institution_id
- campus_id
- board
- status

### POST /v1/programs
Create program/course.

### GET /v1/programs/{id}
Get details.

### PUT /v1/programs/{id}
Update.

### PATCH /v1/programs/{id}/status
Activate/deactivate.

---

## Classes

### GET /v1/classes
List classes.

Filters:
- institution_id
- campus_id
- academic_year_id
- program_id
- class_teacher_user_id
- status

### POST /v1/classes
Create class/section/batch.

### GET /v1/classes/{id}
Get class details.

### PUT /v1/classes/{id}
Update class details.

### PATCH /v1/classes/{id}/status
Activate/deactivate.

---

## Institution Configuration Dashboard

### GET /v1/institutions/{id}/configuration-summary
Returns:
- campuses_count
- active_academic_year
- programs_count
- classes_count
- pending_setup_items