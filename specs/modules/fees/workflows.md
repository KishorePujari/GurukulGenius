# Fees Module Workflows

## 1. Fee Plan Setup Workflow
1. Authorized user opens fee plan screen.
2. Creates or updates fee plan.
3. Adds fee components and billing schedule.
4. Defines applicability by academic scope.
5. Saves plan.
6. Plan becomes available for invoice generation.

---

## 2. Invoice Generation Workflow
1. User selects fee plan and target scope.
2. System resolves eligible students/families.
3. Invoice lines are generated using fee plan rules.
4. Due dates, concessions, and late-fee defaults are applied.
5. Invoice records are stored.
6. Notification/reminder hooks become eligible.

---

## 3. Manual Collection Workflow
1. Fee collector searches student or family.
2. System loads open invoices and dues.
3. Collector records payment amount and mode.
4. System allocates amount to selected invoice(s).
5. Receipt is generated.
6. Payment confirmation may be sent.
7. Audit log recorded.

---

## 4. Online Payment Workflow
1. Parent opens fee portal.
2. Selects due invoice(s).
3. Payment intent created.
4. Gateway redirects / processes payment.
5. Success/failure callback updates payment status.
6. Receipt generated for successful payment.
7. Reconciliation flow tracks final settlement.

---

## 5. Discount / Concession Workflow
1. Discount request is created.
2. Approver reviews amount/percentage and reason.
3. Approver accepts or rejects.
4. Approved concession updates invoice or future billing.
5. Audit trail preserved.

---

## 6. Reminder Workflow
1. Due engine identifies unpaid invoices.
2. Reminder rules determine schedule and channel.
3. Notification queue entries are generated.
4. Delivery tracked.
5. Escalation occurs if still unpaid.

---

## 7. Reconciliation Workflow
1. Finance user opens reconciliation screen.
2. Loads gateway/bank transaction records.
3. System suggests matches.
4. User confirms or resolves mismatches.
5. Reconciliation logs preserved.