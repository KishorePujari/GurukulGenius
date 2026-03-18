# Students Module API Contracts

Base path:
`/v1`

---

## Student List / Detail

### GET /v1/students
List students visible to current user.

Supports:
- pagination
- search
- campus filter
- academic_year filter
- program filter
- class filter
- status filter

### POST /v1/students
Create a student.

### GET /v1/students/{id}
Get student profile summary/detail.

### PUT /v1/students/{id}
Update student profile.

---

## Sensitive Detail

### GET /v1/students/{id}/sensitive
Get sensitive student fields.
Permission:
`students.sensitive.view`

### PUT /v1/students/{id}/sensitive
Update sensitive fields.
Audit required.

---

## Parent / Guardian Mapping

### GET /v1/students/{id}/parents
List parent/guardian mappings.

### POST /v1/students/{id}/parents
Create/link parent or guardian.

### PUT /v1/students/{id}/parents/{mapping_id}
Update mapping.

### PATCH /v1/students/{id}/parents/{mapping_id}/status
Activate/deactivate mapping.

---

## Health

### GET /v1/students/{id}/health
Get health record.

### PUT /v1/students/{id}/health
Create/update health record.

---

## Behavior

### GET /v1/students/{id}/behavior
List behavior/discipline/achievement entries.

### POST /v1/students/{id}/behavior
Create behavior/achievement entry.

### PUT /v1/students/{id}/behavior/{record_id}
Update entry.

---

## Documents

### GET /v1/students/{id}/documents
List documents.

### POST /v1/students/{id}/documents
Upload document metadata/file reference.

### PUT /v1/students/{id}/documents/{document_id}
Update verification or remarks.

---

## Academic Mapping / Promotion

### GET /v1/students/{id}/academic-profiles
List student academic history.

### POST /v1/students/promote
Bulk or individual promotion.

### POST /v1/students/transfer
Transfer student.

### POST /v1/students/generate-tc
Generate TC / migration output.

---

## Import

### POST /v1/students/import
Create import job.

### GET /v1/students/import/{job_id}
Get import job result.