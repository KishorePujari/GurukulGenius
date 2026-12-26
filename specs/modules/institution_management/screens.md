# Institution Management Screens

## Screen 1: Institution List

Purpose:
View all institutions visible to the current user.

Access:
- COMPANY_CEO
- COMPANY_ASSOCIATE

Platform Settings is online only. Authorized company users open Continue setup
or Readiness on the institution row to review launch checks and pilot approvals.

Columns:
- institution name
- institution code
- type
- board summary
- campus count
- status
- created date

Actions:
- create institution
- view institution
- edit institution
- activate/deactivate institution

Filters:
- institution type
- status
- board
- region/state

---

## Screen 2: Institution Create / Edit

Purpose:
Create or manage institution profile.

Access:
- COMPANY_CEO
- COMPANY_ASSOCIATE

Add Institution reuses the profile controls. Create now saves minimum details;
Continue adds branding, campuses, academics, an administrator and review.
Resume setup lists the current operator's saved drafts. Existing institutions
use Edit, not a new setup job.

Fields:
- institution name
- institution code
- institution type
- legal entity name
- registration number
- address
- state
- country
- contact email
- contact phone
- timezone
- supported boards
- default language
- active status
- OTP login and private account activation after import (no shared password).

Configuration fields:
- logo
- short name
- custom domain
- theme colors
- receipt header/footer text
- certificate header/footer text

Actions:
- save
- save draft
- activate/deactivate

---

## Screen 3: Campus List

Purpose:
Manage campuses under an institution.

Access:
- COMPANY_CEO
- COMPANY_ASSOCIATE

- SUPER_ADMIN (own institution only)

Open Settings > Campus Management. Company roles can also use the shortcut
on an institution row. Platform Settings remains company-only and online.

Columns:
- campus name
- campus code
- address
- campus admin
- courses count
- active status

Actions:
- create campus
- edit campus
- activate/deactivate campus
- view campus details

---

## Screen 4: Campus Create / Edit

Purpose:
Create or update campus details.

Fields:
- institution
- campus name
- campus code
- address
- city
- state
- postal code
- contact email
- contact phone
- principal
- campus admin
- active status

Optional configuration:
- working hours
- default attendance mode
- holiday calendar
- transport enabled
- hostel enabled

Actions:
- save
- activate/deactivate

---

## Screen 5: Academic Year List

Purpose:
Manage academic years for the institution.

Access: online via Settings > Academic Years for Campus Admin (view only);
Settings > Academic Year Management for Super Admin
(own institution only; masters.view for read access or masters.manage for
changes including Set Current). Authorized company users can also open the
editor via Institution Management > Academic Years with the institution locked.
School-facing academic year lookups and Class Sections setup retain their
separate permissions.

Columns:
- academic year name
- start date
- end date
- status
- active flag

Actions:
- create academic year
- edit academic year
- activate academic year
- close academic year

---

## Screen 6: Academic Year Create / Edit

Fields:
- academic year name
- start date
- end date
- result publication start date
- admission start date
- status

Rules:
- only one active academic year at a time per institution unless multi-year overlap is explicitly allowed

---

## Screen 7: Program / Course List

Purpose:
Manage courses/programs offered by the institution or campus.

Access:
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL
- COMPANY roles for support

Columns:
- course/program code
- name
- board/program type
- duration
- campus
- active status

Actions:
- create
- edit
- activate/deactivate
- map classes/sections

Examples:
- Nursery
- Grade 8 CBSE
- BCom
- BSc Computer Science
- Java Bootcamp

---

## Screen 8: Program / Course Create / Edit

Fields:
- institution
- campus
- program/course code
- program/course name
- type
- board
- duration
- academic structure type (yearly/semester/trimester/batch)
- max intake
- active status

Optional:
- prerequisite rules
- subject model
- attendance policy reference
- grading policy reference

---

## Screen 9: Class / Section / Batch List

Purpose:
Manage teaching groups under programs/courses.

Access:
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL

Columns:
- class/batch name
- section
- academic year
- campus
- course/program
- class teacher/mentor
- active status

Actions:
- create class
- edit class
- assign class teacher
- assign room
- activate/deactivate

---

## Screen 10: Class / Section / Batch Create / Edit

Fields:
- campus
- academic year
- course/program
- class name
- section name
- batch name (for training institutes if needed)
- room
- capacity
- class teacher
- coordinator
- active status

---

## Screen 11: Institution Configuration Dashboard

Purpose:
Single place to review configuration completion.

Access:
- CHAIRMAN_FOUNDER
- SUPER_ADMIN
- COMPANY roles

Widgets:
- campuses configured
- active academic year
- courses configured
- classes configured
- teacher mappings pending
- required setup incomplete

Actions:
- jump to missing setup screens
