# Academics Module Roles and Permissions

Course and subject catalogs require the selected institution's academic feature.
Academic view/manage permits reading; editing requires existing master management
rights or the matching courses.manage or subjects.manage permission. Teaching
hours use timetable.manage and the selected campus's TIMETABLE feature.

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view institution academic configuration
- support onboarding and troubleshooting
- review course/section setup

Cannot:
- perform institution mutations unless explicitly granted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view academic configuration summary
- review course/section structure
- view high-level academic setup completeness

### SUPER_ADMIN
Can:
- manage courses/program academic mappings
- manage sections
- manage section assignments
- manage academic role catalogs
- manage attendance-policy mappings
- view timetable/exam setup foundation

### CAMPUS_ADMIN
Can:
- manage campus academic setup
- manage sections
- manage section staffing
- manage section attendance-policy mappings
- use shared course and subject mappings without editing institution defaults

### PRINCIPAL / VICE_PRINCIPAL
Can:
- manage sections
- manage academic staffing assignments
- manage timetable-related setup where permitted
- review academic structure and readiness

---

## Academic Roles

### TEACHER
Can:
- view assigned section structure
- view subject mappings relevant to assigned sections
- view timetable/exam data relevant to assigned classes when enabled

Cannot:
- manage academic structures unless explicitly granted

---

# Suggested Permission Codes

academics.view
academics.sections.manage
academics.course_subject.manage
academics.assignment_roles.manage
academics.section_assignments.manage
academics.attendance_policy_mapping.manage
academics.timetable.manage
academics.exams.manage
