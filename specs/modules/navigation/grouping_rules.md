# Navigation Grouping Rules

This document defines how navigation items should be grouped.

---

# 1. Global Group Names

Recommended standard groups:

- Dashboard
- Students
- Staff
- Academics
- Attendance
- Exams
- Fees & Finance
- Transport
- Library
- Visitor & Security
- Communication
- LMS & AI Learning
- Reports
- Settings
- Software Capabilities
- Administration

Not every role sees every group.

---

# 2. Software Capabilities Group

Visible primarily to company-level roles.

Purpose:
Manage global software-wide capabilities and master data.

Examples:
- Countries
- States
- Languages
- Qualifications
- Boards
- Departments
- Designations
- Attendance Statuses
- Leave Types
- Fee Categories
- Asset Categories
- Payment Modes
- Document Types
- Notification Channels
- Workflow Statuses
- Platform Templates
- Platform Role Catalog

This is the correct place for global master data.

---

# 3. Settings Group

Visible to institution and campus leadership.

Purpose:
Manage institution-level configuration.

Examples:
- Institution Profile
- Campuses
- Academic Years
- Courses / Programs
- Subjects
- Sections / Batches
- Attendance Settings
- Fee Plans
- Exam Settings
- Timetable Settings
- Payroll Settings
- Notification Templates
- Report Templates
- Certificate Templates
- Pickup Rules
- Transport Rules
- Library Policies

This is the correct place for institution-specific setup.

---

# 4. Root Action Placement Rules

A function should appear at root level when it is:

- high frequency
- time-sensitive
- core to the user's day
- used repeatedly throughout the day

Examples:
- teacher: Take Attendance
- teacher: Homework
- finance staff: Fee Collection
- librarian: Issue / Return
- security: Visitor Check-in

A function should appear under Settings when it is:

- infrequent
- policy/configuration focused
- admin-only
- setup-oriented

---

# 5. Parent and Student Simplicity Rule

Parents and students should not see admin-like grouping.

They should see plain labels such as:
- Attendance
- Fees
- Homework
- Exams
- Transport
- Messages
- Progress
- Library

Do not expose “settings-like” complexity to them.

---

# 6. Company vs Institution Separation Rule

## Company Roles
Can see:
- Software Capabilities
- Multi-tenant Administration
- Institution Management
- Cross-Institution Dashboards
- Platform Reports

## Institution Roles
Can see:
- Settings
- Operational Modules
- Institution Reports

Do not mix software-wide master data into institution settings.