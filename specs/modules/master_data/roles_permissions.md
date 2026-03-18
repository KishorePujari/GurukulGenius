# Master Data Roles and Permissions

Master management permissions depend on scope.

---

# Platform Masters

Manage:

COMPANY_CEO  
COMPANY_ASSOCIATE  

View:

All institution roles (read-only)

---

# Institution Masters

Manage:

CHAIRMAN_FOUNDER  
SUPER_ADMIN  

Optional manage:

CAMPUS_ADMIN (when explicitly allowed)

View:

Principal  
Teachers  
Operational users

---

# Campus Masters

Manage:

CAMPUS_ADMIN  
PRINCIPAL

View:

Teachers  
Operational staff

---

# Permission Rules

Users must have:

masters.view  
masters.create  
masters.update  
masters.activate  
masters.deactivate  

Platform masters require additional permission:

masters.platform.manage