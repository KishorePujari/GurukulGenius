# Data Model - Store Management

---

# 1. store_products

- id
- institution_id
- name
- category
- description
- price
- is_mandatory
- applicable_class_id
- vendor_type (INTERNAL / EXTERNAL)
- status
- created_at

---

# 2. store_product_variants

- id
- product_id
- variant_type (SIZE / COLOR)
- variant_value
- stock_quantity (internal only)
- created_at

---

# 3. store_kits

- id
- institution_id
- name
- class_id
- description
- status

---

# 4. store_kit_items

- id
- kit_id
- product_id
- quantity
- is_optional

---

# 5. store_student_allocations

- id
- student_id
- kit_id (nullable)
- created_at

---

# 6. store_student_items

- id
- student_id
- product_id
- variant_id (nullable)
- required_quantity
- distributed_quantity
- status (PENDING / PARTIAL / COMPLETED)

---

# 7. store_distribution_logs

- id
- student_id
- product_id
- variant_id
- quantity
- distributed_by
- distributed_at
- mode (INTERNAL / VENDOR)

---

# 8. store_inventory_transactions

- id
- product_id
- variant_id
- type (IN / OUT)
- quantity
- reference_type
- reference_id
- created_at

---

# 9. store_vendors

- id
- institution_id
- name
- contact_details
- access_enabled