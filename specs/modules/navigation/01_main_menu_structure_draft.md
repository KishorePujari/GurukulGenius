# Main Menu Structure Draft

Status: **Draft**

Purpose: Define final sidebar structure and nesting.

---

## A. Main heading order (finalize here)

* Home / Dashboard
* Homework - For parents/students/teachers/admins to view homework
* Attendance - For teachers to take attendance | For parents/students to view attendance
* Timetable - For parents/students to view the timetable | For teachers to view class timetable
* Exam Schedule - For teachers to view exam schedule | For parents/students to view exam schedule
* Notice Board - For viewing notices published by the institution
* Circulars - For viewing circulars posted
* Fee - For parents to view and manage fees
* Transport - For parents to monitor their kids' live location
* Operations (Main Menu) - Available only if at least one sub-menu is enabled.
   * * Manage Notices - For admins to post it on Notice board
   * * Manage Circulars - For admins to send circulars
   * * Process Payroll - For processing staff payroll
   * * Manage Expenses - CRUD operations
   * * Manage Homework
   * * Manage Attendance
   * * Collect Fee - For admins/fee collector to collect fee
   * * Store Distribution - For authorized users
* Insights (Main Menu)
* Settings (Main Menu)
* My Space (Main Menu)
* Platform Settings (Main Menu)

---

## B. Platform Settings (software/company controlled)

Visible to: `COMPANY_CEO`, `COMPANY_ASSOCIATE` (and any future company-level admin role)

Proposed children:

* Institution Mgmt
* Campus Mgmt
* Institution Overrides
* Software Capabilities
* Capability Registry
* Capability Features
* Capability Dependencies
* Access Audit
* Role Access (Software)
* Class Roles (Software)
* Master Data (parent)
   * * Boards
   * * Countries
   * * States
   * * Academic Years
   * * Qualifications
   * * Departments
   * * Designations
   * * Roles
   * * Expense Types
---

## C. Settings (institution/business configuration + daily admin)

Visible to: institution leadership/admin roles and allowed operational roles by policy

Proposed children:

* Students
* Courses
* Subjects
* Class Roles (Institution)
* Staff Management
* HR Settings
* Access Control
   * * Users
   * * User Overrides
   * * Role Access (RBAC - Institution)
* Attendance Policy
* Leave Policy
* Manage Timetable
* Notifications Policy (if retained)
* Payroll Settings
* Fee Settings.
* Store Maintenance
---

## D. Insights (reporting + analytics)

Visible to: role-based (leadership + authorized users)

Proposed children:


* Attendance Compliance
* Attendance Review
* Fee Insights
* Staff Insights
* Security / Access Audit


---

## E. My Space (personal + role-context actions)

Visible to: all authenticated users (filtered by capability)

Proposed children:

* Change Password - for all users
* My Leaves - For all staff and students to monitor their leave applications and approvals
* My Payslips - For all staff
* Notifications
* Profile - For staff themselves, student profile for parents
* GURU Assistant


## F. Nesting and caret behavior rules (draft)

- Parent rows with children show caret.
- Leaf rows do not show caret.
- Active child should auto-expand parent.
- Sub-sub menus follow same caret rules as parent.
