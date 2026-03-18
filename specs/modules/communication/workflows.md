# Communication Module Workflows

The workflows below align with current design references. :contentReference[oaicite:2]{index=2}

## 1. Attendance Reminder Workflow
1. Reminder rule configured at institution or campus level.
2. At configured lead time, trigger reminder to teachers.
3. At deadline breach, trigger overdue alert to teacher + principal/campus admin.
4. Delivery status tracked by channel.

---

## 2. Parent Pickup Workflow
1. Pickup reminder rule configured.
2. Trigger before pickup slot based on schedule/event day.
3. Notify parents and optionally front desk/security.

---

## 3. SOS Workflow
1. Authorized actor raises SOS with optional student context.
2. Create SOS record and urgent thread.
3. Fan-out notifications to parent/front desk/security/admin.
4. Track status lifecycle:
   OPEN -> ACKNOWLEDGED -> CLOSED/CANCELLED
5. Maintain full audit trail.

---

## 4. Template Management Workflow
1. Authorized user opens templates manager.
2. Creates or edits a template.
3. Defines variables and channel.
4. Saves template.
5. Template becomes available to compose/broadcast/reminder flows.

---

## 5. Broadcast Workflow
1. Authorized user opens broadcast console.
2. Defines target audience using role/campus/profile filters.
3. Chooses channel(s), fallback order, and schedule.
4. Broadcast is queued.
5. Workers process delivery.
6. Delivery and ack reports become available.

---

## 6. Circular Acknowledgement Workflow
1. Admin sends circular.
2. Recipients receive circular in inbox / external channels as configured.
3. Recipient acknowledges.
4. Admin reviews pending/acked/rejected state.
5. Reminder/escalation may run for non-acknowledged recipients.

---

## 7. Preference and Policy Precedence Workflow
Communication preference resolution order:
1. Feature flag gate
2. Software notification policy
3. Institution notification policy
4. User preference (only if editable)