# Authentication Roles and Permissions

Authentication itself does not enforce business permissions.

It only provides:

- identity
- roles
- tenant context

Permissions are enforced later by RBAC.

---

## Who Can Login

All user roles can login defined at the database. 

Example Roles to include:

- COMPANY_CEO
- COMPANY_ASSOCIATE
- CHAIRMAN
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL
- VICE_PRINCIPAL
- TEACHER
- STUDENT
- PARENT
- HR_ADMIN
- LIBRARIAN
- SECURITY
- DRIVER
- HOSTEL_WARDEN
- STORE_MANAGER

---
## Multi instituion/campus access.

- Parents can have kids studying at different schools, they should be able to access both kids based on mobile number from both institutions. 
- Parents need an option to switch the kids only if they have more than one kid.
- Few of roles can access multiple campuses.

Explicit campus assignments supersede the legacy primary campus, including
when all mappings are revoked. Directory edits by campus-scoped users require
the current and requested campuses to be within their active assignments.
School administrators cannot change shared credentials, link an unrelated
existing account by mobile, or reset a shared login through approval. Use
central account management for these cases. Reset review excludes the
reviewer, peers, higher roles, and unresolved or out-of-scope accounts.

## Who Can Create Accounts

Accounts can be created by:

Super Admin  
Campus Admin  
HR Admin (staff only)  
Admission module (students/parents)

Account creation rules:

- if institution default password is applied, set account flag `force_password_change = true`
- set `password_state = DEFAULT_ASSIGNED`
- first successful login must be routed to mandatory password change screen

---

## Who Can Reset Passwords

Self reset:
- via email link
- via OTP

Admin reset:
- Super Admin
- Campus Admin

Admin reset rules:

- admin-triggered reset sets `force_password_change = true`
- set `password_state = ADMIN_RESET`
- user cannot access business APIs until password is changed

Self-reset rules:

- self-reset (forgot password workflow) sets `force_password_change = true`
- set `password_state = RESET_REQUIRED`
- user must login and complete in-app password change before accessing protected modules
