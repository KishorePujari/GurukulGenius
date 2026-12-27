# Homework Workflows

## 1. Assignment Creation
- teacher creates homework
- assigns audience
- selects Practice (no submission), Classroom (completion check) or Online submission (answer format)
- optionally sets a deadline independently of type; may close published work without setting a deadline
- selects primary language (and optional secondary language)
- types content using native keyboard or phonetic helper
- adds PDF/image/camera attachments
- saves as draft or publishes
- system triggers notifications on publish

Access gate:
- assignment create/edit workflow requires `homework.create`.
- `homework.evaluate` alone is not sufficient to create or modify homework.

Creation actions:
- Save Draft -> status `DRAFT`
- Publish -> status `PUBLISHED` (for new)

---

## 2. Submission
- student submits work
- system marks late if after due date
- submission stored
- submission text must preserve selected language unicode content
- system records attempt number (`1,2,3...`)
- when resubmission not allowed:
  - first successful submission locks further submit actions
- when resubmission allowed:
  - new attempt created with `RESUBMITTED`
  - previous attempt remains for audit history

---

## 2A. Parent Tracking
- parent opens `/homework_parent`
- system shows assigned published homework for active ward
- day-wise grouped with immediate priority:
  - Today
  - Tomorrow
  - Upcoming
  - Overdue
- parent opens homework detail to monitor ward submission/evaluation status

---

## 3. Evaluation
- teacher reviews submission
- assigns marks
- adds feedback
- result published
- system validates marks against homework max marks
- latest evaluation is shown in student/parent detail
- rejected submissions can be re-submitted only if homework allows resubmission

---

## 4. Reminder Flow
- reminder before due
- reminder after missed
- reminder message content must use homework language where template allows

---

## 5. Resubmission
- allowed based on config
- version tracking
- each version tied to attempt number and submitted timestamp
- UI shows latest + historical attempts

---

## 6. AI Flow
- difficulty analysis
- suggestion engine
- performance tracking
