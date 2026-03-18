# Exams Module Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view institution exam readiness and usage summaries
- support implementation and troubleshooting
- review exam/report generation health where authorized

Cannot:
- mutate institution exam data unless explicitly granted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view high-level result trends
- review pass/fail analytics
- review exam readiness and performance summaries
- review campus/class performance comparisons

### SUPER_ADMIN
Can:
- manage exam structures
- create exam schedules
- configure subject/component mappings
- configure grading rules
- manage result publication
- generate report cards and marksheets
- manage correction workflows
- view all reports

### CAMPUS_ADMIN
Can:
- manage campus exam setup
- manage marks workflows for campus scope
- review result readiness
- publish results where allowed
- generate campus reports

### PRINCIPAL / VICE_PRINCIPAL
Can:
- configure or review exams for academic scope
- manage or approve marks entry where policy allows
- review moderation/corrections
- publish results where allowed
- review class and subject analytics

---

## Academic Roles

### TEACHER
Can:
- view assigned exam schedules
- enter marks for assigned classes/subjects/components
- review marks entered by self
- request correction where allowed
- view result summaries for assigned classes

Cannot:
- publish institution-wide results unless explicitly allowed
- alter grading rules

---

## Parent / Student Roles

### PARENT
Can:
- view ward exam schedule
- view published results
- download report cards if allowed
- receive result notifications

### STUDENT
Can:
- view own schedule
- view published results
- download marksheet/report card if allowed

---

# Suggested Permission Codes

exams.view
exams.manage
exams.schedule.manage
exams.subject_mapping.manage
exams.marks.entry
exams.marks.review
exams.marks.import
exams.corrections.review
exams.grading.manage
exams.results.publish
exams.report.view
exams.report.export
exams.parent.view