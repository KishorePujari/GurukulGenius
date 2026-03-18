# Dashboards Roles and Permissions

## Company Roles

### COMPANY_CEO
Can:
- view company-level dashboards
- view cross-institution KPI summaries
- drill down to institution-level summaries
- view growth, financial, and operational analytics
- configure dashboard layouts where allowed

### COMPANY_ASSOCIATE
Can:
- view support dashboards
- view institution onboarding/setup dashboards
- view selected operational metrics where permitted

---

## Institution Leadership

### CHAIRMAN_FOUNDER
Can:
- view institution executive dashboard
- access Overview, Finance, Academics, Workforce, Operations, Transport, Communication, AI Insights
- drill down to campus/course/class-level summaries
- view strategic and exception data

### SUPER_ADMIN
Can:
- view and operate institution admin dashboard
- review setup completeness
- access operational modules from dashboard drilldowns
- manage widget layout if allowed

### CAMPUS_ADMIN
Can:
- view campus dashboard
- access campus-level operational and academic metrics
- view compliance, transport, staff, attendance, and fee status

### PRINCIPAL / VICE_PRINCIPAL
Can:
- view principal dashboard
- access attendance, academics, teacher compliance, student risks, circular ack, exam readiness, communication summaries

---

## Academic Roles

### TEACHER
Can:
- view teacher dashboard
- see assigned classes, attendance pending, homework pending, today's sessions, parent messages, student alerts

### STUDENT
Can:
- view own student dashboard
- see attendance, timetable, assignments, dues if allowed, performance summary, notifications

### PARENT
Can:
- view own ward dashboard
- see child attendance, dues, homework, transport status, exam reminders, progress trends, unread circulars

---

## Operational Roles

### FEE_COLLECTOR / FINANCE
Can:
- view finance dashboard
- see collection, due, overdue, failed payment, reminder and reconciliation widgets

### HR_ADMIN
Can:
- view workforce and payroll dashboard
- see staff counts, leave pending, payroll runs, proof verification pending, appraisal status

### SECURITY / DRIVER / HOSTEL_WARDEN / LIBRARIAN
Can:
- view role-specific operational dashboards where configured

---

# Suggested Permission Codes

dashboard.view
dashboard.configure
dashboard.widget.manage
dashboard.export
dashboard.company.view
dashboard.institution.view
dashboard.campus.view
dashboard.teacher.view
dashboard.parent.view
dashboard.ai_insights.view
dashboard.finance.view
dashboard.transport.view
dashboard.hr.view