# Master Data API Contracts

Base path:

/v1/masters

---

# List Master Sets

GET /v1/masters

Returns list of master categories.

---

# Get Master Values

GET /v1/masters/{master_code}

Example:

GET /v1/masters/BOARDS

Response:

values list.

---

# Create Master Value

POST /v1/masters/{master_code}

Body:

code  
name  
description  
sort_order  

Permission required:

masters.create

---

# Update Master Value

PUT /v1/masters/{master_code}/{value_id}

Body:

name  
description  
status  

---

# Activate / Deactivate Value

PATCH /v1/masters/{master_code}/{value_id}/status

Body:

status