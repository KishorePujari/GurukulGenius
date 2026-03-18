# Workflows - Store Management

---

# 1. Setup Flow

Admin:
- create products
- create kits
- assign kits to classes

---

# 2. Allocation Flow

- system generates student item list
- status = pending

---

# 3. Distribution Flow

Store/Vendor:
- select student
- mark items distributed
- update quantity

System:
- update status
- trigger notifications

---

# 4. Inventory Flow (Internal)

- stock IN (purchase)
- stock OUT (distribution)
- update levels

---

# 5. Notification Flow

Trigger:
- item ready
- partial distribution
- complete distribution

---

# 6. Vendor Flow

- login
- view students
- update distribution