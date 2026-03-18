# Visitor Management Roles

## Company Roles

COMPANY_CEO  
COMPANY_ASSOCIATE

Permissions:

view institution visitor analytics  
support configuration  

Cannot modify visitor records unless explicitly granted.

---

# Institution Leadership

CHAIRMAN_FOUNDER

Can view:

visitor analytics  
campus security reports  
pickup statistics

---

SUPER_ADMIN

Can:

configure visitor system  
manage visitor types  
configure pickup rules  
view visitor logs  
view pickup logs  
view security analytics

---

CAMPUS_ADMIN

Can:

view visitor activity  
view gate dashboards  
manage visitor approvals where required  
review pickup logs

---

# Operational Roles

SECURITY

Can:

register visitors  
scan visitor QR  
verify visitor identity  
approve visitor entry  
verify visitor exit  
view pickup approvals

---

TEACHER

Can:

receive pickup requests  
approve student release  
reject pickup request  
view pickup history for class students

---

# Parent

Can:

scan pickup QR  
submit pickup request  
view pickup status  
view pickup history

---

# Suggested Permissions

visitor.view  
visitor.register  
visitor.checkin  
visitor.checkout  
visitor.type.manage  
visitor.report.view  

pickup.request  
pickup.approve  
pickup.reject  
pickup.verify_exit  
pickup.report.view