# Staff Module — Page Bindings

## Capability
STAFF

---

## Page: Staff List

route: /staff

view_feature: staff.view

navigation:
- group: HR

actions:
- add → staff.create
- edit → staff.update
- terminate → staff.manage

---

## Page: Staff Profile

route: /staff/:id

view_feature: staff.view

---

## Page: Payroll

route: /staff/payroll

view_feature: payroll.view

actions:
- process → payroll.manage