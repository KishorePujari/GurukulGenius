# Communication System Spec (Current + Next)

## Goals
- Unified in-app communication for homework, circulars, direct messages, reminders, and SOS.
- Respect feature flags, RBAC, and user notification preferences.
- Support multi-channel delivery through queue workers.

## Core Entities
- `communication_threads`
- `communication_messages`
- `communication_thread_participants`
- `communication_inbox`
- `notification_device_tokens`
- `notification_delivery_queue`
- `notification_reminder_rules`
- `sos_alerts`

## Channels
- In-app inbox (primary, immediate).
- Push (mobile/web token based).
- Email/SMS/WhatsApp (queued for worker integration).

## Scenarios
- Teacher posts homework -> targeted class roles/profiles -> inbox + push.
- Principal/admin sends circular -> role broadcast.
- Parent/teacher/staff direct thread -> one/many recipients.
- Attendance reminder -> reminder rule run -> teacher notification.
- Parent pickup reminder -> scheduled reminder to parent cohort.
- SOS urgent pickup/safety -> high priority fanout to parent/front desk/security/admin.

## Rule Engine (Reminder)
- Rule types: attendance reminder, attendance overdue, pickup reminder, custom.
- Scope: institution or campus.
- Targets: role list and/or explicit profile IDs.
- Timing: trigger time + minutes-before config.
- Execution: scheduler/worker triggers communication send.

## Fallback Logic
- If push token absent -> in-app only.
- If external channel unavailable -> retry in queue with backoff.
- If user preference disables optional alert -> skip and log skip reason.

## Scheduling
- Immediate sends for manual communication and SOS.
- Cron/worker-based for reminder rules.
- Retry queue processes `PENDING` rows by `next_attempt_at`.

## Non-Functional
- Must remain tenant-safe.
- Must remain auditable.
- Must degrade gracefully on channel failure.
