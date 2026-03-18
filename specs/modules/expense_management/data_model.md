# Expense Data Model

---

# expenses

id  
institution_id  
campus_id  
category_id  
amount  
vendor_id  
payment_mode  
bill_number  
description  
status  
approved_by  
approved_at  
created_at  
updated_at  

---

# expense_categories

id  
name  
parent_category_id  

---

# vendors

id  
name  
contact  
gst_number  

---

# recurring_expenses

id  
category_id  
amount  
frequency  
next_run_date  

---

# petty_cash

id  
campus_id  
balance  

---

# petty_cash_transactions

id  
petty_cash_id  
amount  
purpose  
attachment  
date  

---

# budgets

id  
category_id  
amount  
period  

---

# expense_attachments

id  
expense_id  
file_url  