# Users Module — Page Bindings

## Capability
USERS

---

## Page: Users List

route: /users

view_feature: users.view

navigation:
- group: Administration
- label: Users

actions:
- add_user → users.create → hide
- edit_user → users.update → hide
- disable_user → users.delete → hide

roles:
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- others → none

demo:
- visible: limited
- write_blocked: true

guru:
- "Add new user"
- "Show inactive users"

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