# Attendance Roles and Permissions

## Company Roles

### COMPANY_CEO / COMPANY_ASSOCIATE
Can:
- view cross-institution attendance insights
- view module status and troubleshooting diagnostics
- support policy review where authorized

Cannot:
- perform institution attendance actions unless explicitly allowed

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view attendance dashboards
- review institution attendance trends
- drill into campus/course/class summaries

### SUPER_ADMIN
Can:
- configure attendance policies
- assign effective attendance configuration
- view and manage all attendance sessions in institution
- review compliance
- review and approve corrections/leaves where configured
- generate reports

### CAMPUS_ADMIN
Can:
- manage campus attendance policies where allowed
- view and manage campus attendance
- review compliance
- review and approve corrections/leaves where configured
- generate campus reports

### PRINCIPAL / VICE_PRINCIPAL
Can:
- review attendance dashboards
- drill down by class/course/teacher/student
- review compliance
- review corrections
- approve/reject correction and leave requests where allowed
- view reports

## Academic Roles

### TEACHER
Can:
- take attendance for assigned scope
- review previous attendance
- edit attendance within policy limits
- submit correction requests
- review class leave requests where applicable
- view assigned class attendance summaries

Cannot:
- create/modify attendance policies
- access unrelated classes

## Parent / Student Roles

### PARENT
Can:
- view ward attendance
- view ward attendance trends and summary
- apply leave for ward
- view leave request status

### STUDENT
Can:
- view own attendance
- view shortage/threshold alerts if enabled

## Suggested Permission Codes

attendance.view
attendance.mark
attendance.review
attendance.edit
attendance.policy.view
attendance.policy.manage
attendance.compliance.view
attendance.report.view
attendance.report.export
attendance.leave.request
attendance.leave.review
attendance.correction.request
attendance.correction.review
attendance.parent.view