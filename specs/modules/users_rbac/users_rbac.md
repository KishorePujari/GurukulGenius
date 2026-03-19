# Users & RBAC Module — Page Bindings

## Capability
USERS_RBAC

---

## Page: Users & Access Dashboard

route: /users-rbac

view_feature: users.view

navigation:
- group: Administration
- label: Users & Access

actions:
- open_users → users.view → show
- open_roles → roles.view → show
- open_overrides → overrides.view → hide
- open_audit → access_audit.view → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show access summary"
- "Which users have override permissions?"

---

## Page: Users

route: /users-rbac/users

view_feature: users.view

navigation:
- group: Administration
- label: Users

actions:
- add_user → users.create → hide
- edit_user → users.update → hide
- disable_user → users.delete → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show inactive users"
- "Add a new user"

---

## Page: User Detail

route: /users-rbac/users/:id

view_feature: users.view

actions:
- update_user → users.update → hide
- add_profile → users.manage → hide
- add_override → overrides.manage → hide
- suspend_user → users.delete → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → full
- CAMPUS_ADMIN → partial
- others → none

---

## Page: Roles

route: /users-rbac/roles

view_feature: roles.view

navigation:
- group: Administration
- label: Roles

actions:
- create_role → roles.create → hide
- edit_role → roles.update → hide
- clone_role → roles.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → partial/full as configured
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show all roles"
- "What permissions does TEACHER have?"

---

## Page: Role Permission Matrix

route: /users-rbac/roles/:id/permissions

view_feature: permissions.view

navigation:
- appears_in_sidebar: false
- contextual_page: true

actions:
- update_permission → permissions.manage → hide
- bulk_allow → permissions.manage → hide
- bulk_revoke → permissions.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → partial/full as configured
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Explain this role matrix"
- "Which permissions belong to ATTENDANCE?"

---

## Page: Tenant Overrides

route: /users-rbac/tenant-overrides

view_feature: overrides.view

navigation:
- group: Administration
- label: Tenant Overrides

actions:
- add_override → overrides.manage → hide
- remove_override → overrides.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → partial if institution-scoped override management allowed
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show tenant permission overrides"
- "Which overrides are active for this school?"

---

## Page: User Overrides

route: /users-rbac/user-overrides

view_feature: overrides.view

navigation:
- group: Administration
- label: User Overrides

actions:
- add_user_override → overrides.manage → hide
- revoke_user_override → overrides.manage → hide

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → full/partial as configured
- CAMPUS_ADMIN → partial if allowed
- others → none

demo:
- visible: limited
- interactive: false
- write_blocked: true

guru:
- "Show users with special access"
- "Who has custom permissions?"

---

## Page: Access Audit

route: /users-rbac/audit

view_feature: access_audit.view

navigation:
- group: Reports
- label: Access Audit

actions:
- export_audit → access_audit.export → hide
- filter_audit → access_audit.view → show

roles:
- COMPANY_CEO → full
- COMPANY_ASSOCIATE → full
- SUPER_ADMIN → full
- others → none

demo:
- visible: limited
- interactive: true
- write_blocked: true

guru:
- "Show recent permission changes"
- "Who changed this user's access?"