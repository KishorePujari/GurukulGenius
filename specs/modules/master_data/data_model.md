# Master Data Data Model

Master data is implemented using a reference catalog system.

---

# code_set

Defines a master category.

Fields:

id  
code  
name  
scope  
description  
allow_override  
status  
created_at  
updated_at  

Example rows:

BOARDS  
DEPARTMENTS  
DESIGNATIONS  

---

# code_value

Stores values within a master.

Fields:

id  
code_set_id  
code  
name  
institution_id nullable  
campus_id nullable  
description  
sort_order  
status  
metadata_json  
created_at  
updated_at  

---

# Scope Rules

Platform value:

institution_id NULL  
campus_id NULL  

Institution value:

institution_id set  

Campus value:

institution_id set  
campus_id set  

---

# Example

code_set

BOARDS

code_value

CBSE  
STATE  
ICSE