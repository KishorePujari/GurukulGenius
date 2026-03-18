# Master Data Screens

The Master module provides a unified master management interface.

---

# Master Catalog Screen

Purpose:

List all master categories.

Columns:

master name  
scope  
module  
status  

Filters:

scope  
module  
active/inactive  

Actions:

view values  
manage values  

---

# Master Values Screen

Purpose:

Manage values within a master.

Columns:

code  
name  
description  
scope  
status  
sort_order  

Actions:

create  
edit  
activate  
deactivate  

---

# Create / Edit Master Value

Fields:

code  
name  
description  
status  
sort_order  

Optional:

metadata_json  

Validation:

code must be unique within master.

---

# Scope Display

UI must display scope clearly:

Platform  
Institution  
Campus  

Platform values appear read-only for institutions.