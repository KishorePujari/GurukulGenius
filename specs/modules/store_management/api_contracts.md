# API Contracts - Store Management

Base: /v1/store

---

# Products

GET /products  
POST /products  
PUT /products/{id}  
DELETE /products/{id}  

---

# Kits

GET /kits  
POST /kits  
PUT /kits/{id}  

---

# Allocation

POST /allocate  
GET /students/{id}/items  

---

# Distribution

POST /distribute  
GET /distribution/logs  

---

# Inventory

POST /inventory/in  
POST /inventory/out  
GET /inventory  

---

# Vendor

GET /vendor/students  
POST /vendor/distribute  

---

# Reports

GET /reports/pending  
GET /reports/completion  
GET /reports/stock  