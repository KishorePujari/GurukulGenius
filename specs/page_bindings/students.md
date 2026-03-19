# Students Module — Page Bindings

## Capability
STUDENTS

---

## Page: Student List

route: /students

view_feature: students.view

navigation:
- group: Students

actions:
- add → students.create
- edit → students.update
- transfer → students.manage

roles:
- ADMIN → full
- TEACHER → view
- PARENT → none

---

## Page: Student Profile

route: /students/:id

view_feature: students.view

actions:
- update → students.update

---

## Page: Admission

route: /students/admission

view_feature: students.create

actions:
- submit → students.create

---

## Page: Promotion

route: /students/promote

view_feature: students.manage