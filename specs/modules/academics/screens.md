# Academics Module Screens

This screen inventory aligns with the currently implemented screens and expected next-step expansion.

## Screen 1: class_sections.html

Purpose:
Manage class/section academic structure.

Core functions:
- create section
- edit section
- assign course/program
- assign academic year
- assign class teacher / coordinator
- map staffing baseline

Fields:
- campus
- academic year
- course/program
- class name
- section name
- room
- class teacher
- coordinator
- active status

---

## Screen 2: courses_master.html

Purpose:
Manage course setup and mappings.

Core functions:
- create/edit courses
- map subjects to courses
- manage course-level academic metadata
- manage course attendance-policy mappings

Fields:
- course/program code
- name
- type
- board/program type
- academic structure type
- duration
- status

Subsections:
- course-subject mappings
- course attendance-policy mappings

---

## Screen 3: subjects_master.html

Purpose:
Manage institution subjects and subject metadata.

Core functions:
- subject creation/edit
- subject code and category
- subject active/inactive
- support mapping into courses/programs

Fields:
- subject code
- subject name
- category
- board/program type
- status

---

## Screen 4: class_assignment_roles_software.html

Purpose:
Manage software-level assignment role catalog.

Examples:
- class teacher
- coordinator
- mentor
- subject teacher
- homeroom role

Functions:
- create/edit software-level assignment roles
- activate/deactivate roles

---

## Screen 5: class_assignment_roles_institution.html

Purpose:
Manage institution-level assignment role catalog.

Functions:
- create/edit institution-specific assignment roles
- override/extend software-level roles where allowed
- activate/deactivate

---

## Screen 6: timetable_exams.html

Purpose:
Entry point for timetable/exam configuration.

Current scope:
- lightweight setup foundation
- future expansion into full timetable/exam management

Functions:
- navigate to timetable configuration
- navigate to exam configuration
- display readiness/setup dependencies

---

## Suggested Next Screens

### Section Assignment Composer
Purpose:
Compose and manage staff assignments to sections.

### Course Subject Mapping Manager
Purpose:
Map subject catalog to course/program structure.

### Course Attendance Policy Mapping
Purpose:
Map default attendance behavior at course level.

### Section Attendance Policy Mapping
Purpose:
Override attendance behavior at section level.