# Homework Roles & Permissions

## Teacher
- create homework
- edit homework
- evaluate submissions

## Student
- view homework
- submit homework

## Parent
- view homework
- view performance
- access dedicated parent feed (`/homework_parent`) scoped to active ward/profile context

## Company Roles (COMPANY_CEO, COMPANY_ASSOCIATE)
- cross-institution view for manage feed, calendar and analytics (as permitted by scope)

## Institution Leadership (SUPER_ADMIN, CAMPUS_ADMIN, PRINCIPAL)
- view/manage institution homework
- analytics
- on `/homework_parent`, institution leadership users are auto-scoped to active profile campus by default (campus filter hidden), except `SUPER_ADMIN`.

---

## Access and navigation

- One Homework entry. homework.manage opens the assignment list; homework.view alone opens the published feed. Calendar, published feed and analytics stay within Homework according to access.
- homework.manage covers authoring, attachments and evaluation. Teachers edit their own assignments. Institution, campus and teaching scope still apply.
- Families only act for linked, eligible learners. Classroom completion follows the institution policy; submission is not a grading permission.
- Authorized company roles, Super Admin and chairman roles manage institution settings. Principals can also review pending publication requests with management permission.
- Campus selector on the published feed is restricted to company roles, CHAIRMAN_FOUNDER and SUPER_ADMIN; other roles follow their active campus context.
