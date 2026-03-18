# Finance Analytics Data Model

---

# income_summary (derived)

period  
total_income  

---

# expense_summary (derived)

period  
total_expense  

---

# profit_loss_summary (derived)

period  
income  
expense  
profit  

---

# No separate storage needed initially
Use aggregated queries from:

- fee_payments
- expenses