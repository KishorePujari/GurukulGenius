# Exams Module Screens

## Screen 1: exams_dashboard.html

Purpose:
Overall examination dashboard.

Widgets:
- active exams
- upcoming exams
- marks pending entry
- marks entry completion %
- result publication pending
- subject performance overview
- class performance overview
- correction requests pending
- report generation queue

---

## Screen 2: exam_definitions.html

Purpose:
Create and manage exam structures.

Functions:
- create exam cycle
- define exam type
- define term/semester linkage
- set dates
- activate/deactivate exam

Fields:
- exam code
- exam name
- exam type
- academic year
- campus
- program/course/class applicability
- schedule window
- status

Examples:
- Unit Test 1
- Mid Term
- Semester 1
- Final Exam

---

## Screen 3: exam_components.html

Purpose:
Define evaluation components.

Functions:
- add theory / practical / viva / project / internal
- set max marks
- set weightage
- enable grade-only mode

Fields:
- component name
- component type
- max marks
- weightage
- pass marks
- mandatory flag

---

## Screen 4: exam_subject_mapping.html

Purpose:
Map subjects and components to exams.

Functions:
- choose exam
- choose subject
- map component(s)
- define evaluator scope
- set mark entry mode

---

## Screen 5: exam_schedule.html

Purpose:
Create and review exam timetable.

Functions:
- date and time mapping
- room allocation if needed
- invigilator metadata if needed
- publish schedule

Fields:
- exam
- subject
- component
- date
- start time
- end time
- room
- notes

---

## Screen 6: marks_entry.html

Purpose:
Teacher/admin marks entry screen.

Functions:
- select exam
- select class/subject/component
- list students
- enter marks
- save draft
- submit final
- mark absent
- import marks where allowed

Views:
- table entry
- compact mobile entry
- component-wise tabs

---

## Screen 7: marks_review.html

Purpose:
Review entered marks before publication.

Functions:
- view by class
- view by subject
- identify missing entries
- identify outlier values
- open correction flow
- lock/reopen if policy allows

---

## Screen 8: grading_policy.html

Purpose:
Manage grading and result rules.

Functions:
- create grading scale
- define grade ranges
- define pass/fail rules
- define percentage conversion
- define GPA/grade point rules where needed
- define result status rules

---

## Screen 9: result_publication.html

Purpose:
Review and publish results.

Functions:
- readiness check
- missing marks summary
- publish/unpublish where allowed
- publish by exam/class/program
- notify parents/students

---

## Screen 10: report_cards.html

Purpose:
Generate and manage report cards / marksheets.

Functions:
- preview report card
- choose template
- generate PDF
- bulk generate
- regenerate after correction where allowed
- print/download

---

## Screen 11: exam_corrections.html

Purpose:
Manage exam mark correction workflows.

Functions:
- request correction
- review correction
- old/new marks comparison
- reason capture
- approval/rejection
- audit log visibility

---

## Screen 12: exam_analytics.html

Purpose:
Performance analytics.

Widgets:
- average marks
- pass percentage
- top performing classes
- weak subjects
- topper list
- section comparison
- mark distribution
- improvement/decline trends

---

## Screen 13: parent_exam_view.html

Purpose:
Parent-facing result view.

Functions:
- published exam list
- report card download
- subject-wise marks/grades
- progress comparison across exams
- teacher remarks where enabled

---

## Screen 14: hall_ticket_readiness.html

Purpose:
Exam readiness and hall-ticket support where relevant.

Functions:
- eligibility checks
- pending dues / missing data / blocked conditions where policy uses them
- hall-ticket generation status