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

Hierarchy guardrails:
- No one (except higher role) can modify peer/higher role access.
- `CAMPUS_ADMIN` cannot modify `COMPANY_*`, `CHAIRMAN_FOUNDER`, `SUPER_ADMIN`, or other `CAMPUS_ADMIN` users/role rows.
- `SUPER_ADMIN` can manage institution roles below `SUPER_ADMIN` only.
- `COMPANY_ASSOCIATE` can manage institution roles, but not `COMPANY_ASSOCIATE`/`COMPANY_CEO` rows.
- `COMPANY_CEO` can manage all rows.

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

Scoped to target account hierarchy:
- user override APIs and UI must block peer/higher target accounts.

## Audit
- access_audit.view
- access_audit.export
