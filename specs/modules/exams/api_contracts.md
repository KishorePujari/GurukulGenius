# Exams API Contracts

Base:
`/v1/exams`

## Exam Definitions

### GET /definitions
List exams.

### POST /definitions/upsert
Create or update exam definition.

### GET /definitions/{id}
Get exam detail.

---

## Components

### GET /definitions/{id}/components
List exam components.

### POST /definitions/{id}/components/upsert
Create or update exam component.

---

## Subject Mappings

### GET /definitions/{id}/subject-mappings
List subject mappings.

### POST /definitions/{id}/subject-mappings/upsert
Create or update subject mapping.

---

## Schedules

### GET /schedules
List schedules.

### POST /schedules/upsert
Create or update exam schedule.

---

## Marks Entry

### GET /marks-entry
Load marks entry data.

Filters:
- exam_id
- class_id
- subject_id
- component_id

### POST /marks-entry/upsert
Save or submit marks entries.

### POST /marks-entry/import
Import marks where enabled.

---

## Marks Review / Corrections

### GET /marks-review
Return marks review summary.

### GET /corrections
List correction requests.

### POST /corrections/request
Create correction request.

### POST /corrections/review
Approve/reject correction request.

---

## Grading

### GET /grading-policies
List grading policies.

### POST /grading-policies/upsert
Create or update grading policy.

### GET /grading-policies/{id}/ranges
List grading ranges.

### POST /grading-policies/{id}/ranges/upsert
Create or update grading range.

---

## Results

### GET /results
List results.

### GET /results/{studentId}
Get student result detail.

### POST /results/publish
Publish results.

### POST /results/unpublish
Unpublish results where policy allows.

---

## Report Cards

### GET /report-cards/preview
Preview report card.

### POST /report-cards/generate
Generate report card(s).

### GET /report-cards/job/{jobId}
Get generation status.

---

## Analytics

### GET /analytics/summary
Return exam analytics summary.

### GET /analytics/distribution
Return mark/grade distributions.

### GET /analytics/comparison
Return class/section/subject comparison.