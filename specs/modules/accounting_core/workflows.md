# Accounting Core Workflows

## 1. Auto Journal Workflow

1. Event occurs in source module
   - fee collected
   - expense approved
   - payroll run posted
2. Journal template resolved
3. Voucher generated
4. Voucher balanced and posted
5. Audit event recorded
6. Dashboard/report refreshes

---

## 2. Manual Journal Workflow

1. Finance user creates journal
2. Adds debit and credit lines
3. System validates balance
4. Optional document attached
5. Voucher posted
6. Audit event recorded

---

## 3. Bank Reconciliation Workflow

1. Bank statement imported or entered
2. System attempts auto-match
3. AI suggests likely matches
4. Finance user reviews unmatched items
5. Match/reject/manual adjust
6. Reconciliation summary saved

---

## 4. Period Close Workflow

1. Select open period
2. System validates:
   - unposted vouchers
   - reconciliation gaps
   - missing mandatory documents
   - unresolved exceptions
3. User performs soft close
4. Final close with authorization
5. Closed period becomes read-only except controlled reopen flow

---

## 5. Document Compliance Workflow

1. Voucher or source entry created
2. Required document rule evaluated
3. Missing document flagged
4. Finance/audit user reviews completeness
5. Exception panel updated

---

## 6. AI Insight Workflow

1. Scheduled finance scan runs
2. Trial/accounting data analyzed
3. Insights generated:
   - anomaly
   - mismatch
   - projected shortfall
   - reconciliation risk
4. Cards displayed on dashboard
5. Drilldown available