# Homework Page Bindings

## Capability
HOMEWORK

---

## Page: Homework Feed

route: /homework

view_feature: homework.view

navigation:
- group: Academics
- label: Homework

roles:
- TEACHER
- STUDENT
- PARENT

---

## Page: Create Homework

route: /homework/create

view_feature: homework.create

roles:
- TEACHER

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

route: /homework/analytics

view_feature: homework.analytics

roles:
- ADMIN
- TEACHER