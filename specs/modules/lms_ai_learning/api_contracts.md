# LMS and AI Learning API Contracts

Base:
`/v1/lms`

## Content

### GET /content
List content items.

### POST /content/upsert
Create or update content item.

### GET /content/{id}
Get content detail.

---

## Assignments

### GET /assignments
List assignments.

### POST /assignments/upsert
Create or update assignment.

### GET /assignments/{id}
Get assignment detail.

### POST /assignments/{id}/submit
Submit assignment.

### POST /assignments/{id}/review
Review submission.

---

## Assessments / Diagnostics

### GET /assessments
List assessments.

### POST /assessments/upsert
Create or update assessment.

### GET /assessments/{id}
Get assessment detail.

### POST /assessments/{id}/attempt
Start/submit attempt.

### POST /assessments/{id}/evaluate
Evaluate attempt.

### POST /diagnostics/run
Run diagnostic and build/update learning profile.

---

## Learning Profile / Mastery

### GET /learning-profile/{studentId}
Get student learning profile.

### GET /mastery/{studentId}
Get student mastery map.

### POST /learning-profile/{studentId}/recompute
Recompute learning profile.

---

## Personalized Learning Path

### GET /learning-path/{studentId}
Get active learning path.

### POST /learning-path/{studentId}/generate
Generate path.

### POST /learning-path/{studentId}/override
Teacher/admin override path.

### POST /learning-path/{studentId}/advance
Advance node or stage.

---

## AI Tutor

### POST /ai-tutor/session/start
Start tutor session.

### POST /ai-tutor/session/{sessionId}/message
Send prompt / receive AI tutor response.

### POST /ai-tutor/session/{sessionId}/end
End tutor session.

---

## Vocabulary / Reading

### GET /vocabulary
List vocabulary items.

### GET /vocabulary/progress/{studentId}
Get vocabulary progress.

### POST /vocabulary/practice
Record vocabulary practice result.

### GET /reading
List reading materials.

### GET /reading/progress/{studentId}
Get reading progress.

### POST /reading/progress/upsert
Update reading progress.

---

## Life Skills

### GET /life-skills/modules
List life skills modules.

### POST /life-skills/modules/upsert
Create or update life skills module.

### GET /life-skills/progress/{studentId}
Get life skills progress.

### POST /life-skills/progress/upsert
Update progress.

---

## Reports / Analytics

### GET /reports/learning-summary
Return learning analytics summary.

### GET /reports/diagnostics
Return diagnostic reports.

### GET /reports/ai-effectiveness
Return AI intervention effectiveness summary.