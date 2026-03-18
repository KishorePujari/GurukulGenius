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

## Who Can Create Accounts

Accounts can be created by:

Super Admin  
Campus Admin  
HR Admin (staff only)  
Admission module (students/parents)

---

## Who Can Reset Passwords

Self reset:
- via email link
- via OTP

Admin reset:
- Super Admin
- Campus Admin