# Homework Page Bindings

## Capability
HOMEWORK

---

## Page: Homework Feed

route: /manage_homework

view_feature: homework.view

navigation:
- group: Operations
- label: Manage Homework

roles:
- TEACHER
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL

---

## Page: Parent Homework

route: /homework_parent

view_feature: homework.view

navigation:
- group: Home
- label: Homework

roles:
- PARENT
- STUDENT
- PRINCIPAL
- CAMPUS_ADMIN
- SUPER_ADMIN
- CHAIRMAN_FOUNDER
- COMPANY_CEO
- COMPANY_ASSOCIATE
- TEACHER

behavior:
- Parent/Student: ward-scoped cards, no page filters
- Admin/Teacher/Company: role-aware filters shown on same page

---

## Page: Homework Detail

route: /homework/:id

view_feature: homework.view

---

## Page: Submit Homework

route: /homework/:id/submit

view_feature: homework.submit

roles:
- STUDENT

---

## Page: Evaluate Homework

route: /homework/:id/evaluate

view_feature: homework.evaluate

roles:
- TEACHER

---

## Page: Analytics

route: /homework_analytics

view_feature: homework.analytics

roles:
- COMPANY_CEO
- COMPANY_ASSOCIATE
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL
- TEACHER
