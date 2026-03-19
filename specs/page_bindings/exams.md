# Exams Module — Page Bindings

## Capability
EXAMS

---

## Page: Exam Dashboard

route: /exams

view_feature: exams.view

navigation:
- group: Academics
- label: Exams

actions:
- create_exam → exams.manage → hide
- open_marks_entry → exams.marks.entry → hide
- open_results → exams.view → show

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → full
- PRINCIPAL → full
- TEACHER → partial
- STUDENT → view
- PARENT → view

demo:
- visible: true
- interactive: true
- write_blocked: true

guru:
- "Show exam summary"
- "Which exams are upcoming?"

---

## Page: Exam Setup

route: /exams/setup

view_feature: exams.manage

navigation:
- group: Settings
- label: Exam Setup

actions:
- create_exam_structure → exams.manage → show
- define_grading → exams.manage → show

roles:
- ADMIN → full
- PRINCIPAL → full
- others → none

---

## Page: Marks Entry

route: /exams/marks

view_feature: exams.marks.entry

navigation:
- group: Exams
- label: Marks Entry

actions:
- enter_marks → exams.marks.entry → show
- bulk_upload → exams.marks.entry → hide
- finalize_marks → exams.manage → hide

roles:
- TEACHER → full
- ADMIN → full
- PRINCIPAL → partial

demo:
- interactive: true
- write_blocked: true

guru:
- "Enter marks for Class 5"
- "Show missing marks"

---

## Page: Results / Report Card

route: /exams/results

view_feature: exams.view

navigation:
- group: Exams
- label: Results

actions:
- generate_report → exams.report → hide
- publish_result → exams.manage → hide
- download_pdf → exams.export → hide

roles:
- ADMIN → full
- PRINCIPAL → full
- TEACHER → partial
- PARENT → view own ward
- STUDENT → view self

---

## Page: Exam Reports

route: /exams/reports

view_feature: exams.report

navigation:
- group: Reports
- label: Exam Reports

actions:
- export_report → exams.export → hide
- view_class_performance → exams.report → show

guru:
- "Show toppers"
- "Which students are weak?"