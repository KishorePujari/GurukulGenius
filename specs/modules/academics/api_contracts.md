# Academics API Contracts

Base:
`/v1/academics`

## Sections and assignments

### GET /sections
List sections.

### POST /sections/upsert
Create or update section.

### GET /teacher-candidates
Return eligible staff candidates for academic assignments.

### GET /section-assignments
List section assignments.

### POST /section-assignments/upsert
Create or update section assignment.

### GET /section-assignments/composer
Load section assignment composer data.

### POST /section-assignments/composer/upsert
Save composer changes.

---

## Course mappings

### GET /course-subject-mappings
List course-subject mappings.

### POST /course-subject-mappings/upsert
Create or update course-subject mappings.

### GET /course-attendance-policy-mappings
List course attendance-policy mappings.

### POST /course-attendance-policy-mappings/upsert
Create or update course attendance-policy mappings.

### GET /section-attendance-policy-mappings
List section attendance-policy mappings.

### POST /section-attendance-policy-mappings/upsert
Create or update section attendance-policy mappings.

---

## Assignment role catalogs

### GET /section-assignment-roles/software
List software-level assignment roles.

### POST /section-assignment-roles/software/upsert
Create or update software-level assignment role.

### GET /section-assignment-roles/institution
List institution-level assignment roles.

### POST /section-assignment-roles/institution/upsert
Create or update institution-level assignment role.