# Accounting Core Roles & Permissions

## Primary Roles

### CHAIRMAN_FOUNDER
Can:
- view high-level statements
- view AI finance/accounting insights
- export summary reports

### SUPER_ADMIN
Can:
- manage accounting setup
- view statements
- view vouchers
- post selected entries if allowed

### FINANCE
Can:
- manage ledgers
- create/post vouchers
- reconcile banks
- close periods
- export reports

### CAMPUS_ADMIN
Can:
- view campus-scoped accounting summaries where allowed
- create limited accounting inputs if policy allows
- not broad global accounting control by default

### AUDITOR
Optional dedicated role:
- view statements
- view vouchers
- view audit logs
- export reports
- no edit/post by default

---

# Suggested Features

- accounting.view
- accounting.manage
- accounting.voucher.create
- accounting.voucher.post
- accounting.voucher.reverse
- accounting.statement.view
- accounting.statement.export
- accounting.reconciliation.manage
- accounting.period.close
- accounting.audit.view
- accounting.ai.view