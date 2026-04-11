# Users Module — Page Bindings

## Capability
USERS

---

## Page: Users List

route: /users

view_feature: users.view

navigation:
- group: Settings
- label: Users

actions:
- add_user → users.manage → hide
- edit_user → users.manage → hide
- disable_user → users.manage → hide
- campus_access_assign → users.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- CHAIRMAN_FOUNDER → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial (institution-scoped)
- PRINCIPAL → partial (institution/campus-scoped)
- others → none

demo:
- visible: limited
- write_blocked: true

guru:
- "Add new user"
- "Show inactive users"
- "Assign campus access"

---

## Page: User Detail

route: /users/:id

view_feature: users.view

actions:
- update → users.update
- reset_password → users.manage

---

## Page: Roles & Permissions

route: /roles

view_feature: users.manage

navigation:
- group: Administration

actions:
- update_permissions → users.manage
