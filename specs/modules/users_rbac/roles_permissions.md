# Users & RBAC Roles & Permissions

## Company Roles
- COMPANY_CEO
- COMPANY_ASSOCIATE

Can manage:
- roles
- permissions
- software defaults
- institution overrides
- user overrides
- access audit

---

## Institution Roles
- SUPER_ADMIN
- CAMPUS_ADMIN

Can manage:
- institution users
- profile assignment
- selected role mapping
- limited overrides as allowed

---

## Principal / Vice Principal
Usually:
- view users in academic scope
- limited access review
- no broad permission editing unless explicitly allowed

---

## Teacher / Parent / Student
Usually:
- self profile only
- no RBAC administration

---

# Suggested Features

## Users
- users.view
- users.create
- users.update
- users.delete
- users.manage

## Roles
- roles.view
- roles.create
- roles.update
- roles.manage

## Permissions
- permissions.view
- permissions.manage

## Overrides
- overrides.view
- overrides.manage

## Audit
- access_audit.view
- access_audit.export
