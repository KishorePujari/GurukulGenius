# Notification Workflows (Design Reference)

## Attendance Workflow
1. Reminder rule configured at institution/campus level.
2. At T-10 (or configured), trigger reminder to teachers.
3. At deadline breach, trigger overdue alert to teacher + principal/campus admin.
4. Track delivery status per channel.

## Parent Pickup Workflow
1. Rule configured for parent-pickup cohorts.
2. Trigger before pickup slot based on timetable/event day.
3. Notify parents + front desk/security if needed.

## SOS Workflow
1. Authorized actor raises SOS with optional student context.
2. Create SOS record and urgent communication thread.
3. Fanout to parent/front desk/security/admin roles.
4. Mark statuses: OPEN -> ACKNOWLEDGED -> CLOSED/CANCELLED.
5. Maintain full audit trail.

## Preference & Policy Precedence
1. Feature flag gate.
2. Software notification policy.
3. Institution notification policy.
4. User preference (only if editable).

## Delivery Strategy
- Create queue entries for each recipient/channel.
- Worker updates `PENDING` -> `SENT`/`FAILED` with retries.
- Keep in-app channel as baseline reliability path.
