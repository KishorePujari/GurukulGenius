# Notification Architecture

Phase 68 background recovery is a silent transport hint, never an inbox
message. See architecture/offline_sync_strategy.md for outbox and scope.

The Gurukul Genius platform includes a unified notification and communication system.

This system must support:

- operational alerts
- academic notifications
- administrative broadcasts
- reminders
- emergency alerts
- parent communication
- circular acknowledgements

The notification system must scale to **lakhs of users** while maintaining reliability and tenant isolation.

---

# 1. Notification Channels

Supported delivery channels:

- In-app notifications
- Mobile push notifications
- Email
- SMS
- Official WhatsApp API

Channel availability may depend on:

- feature flags
- institution configuration
- user preferences

The **in-app channel must always be available** as the baseline delivery method.

---

# 2. Notification System Components

The notification system consists of the following components.

## Template Engine

Responsible for:

- message templates
- variable substitution
- localization support
- multi-channel formatting

Templates must support:

- variables
- language selection
- preview rendering

---

## Notification Queue

Queue table responsible for message delivery.

Each queue entry contains:

- notification_id
- recipient_profile_id
- channel
- payload reference
- status
- retry_count

Statuses include:

PENDING  
SENT  
FAILED  
RETRYING  

---

## Worker Processors

Worker processes must handle delivery asynchronously.

Responsibilities:

- read pending queue items
- dispatch notifications
- retry failures
- update status logs

Workers must never bypass tenant validation.

---

## Notification Inbox

The in-app inbox stores:

- communication threads
- broadcast messages
- reminders
- alerts

Inbox entries must always include:

- institution_id
- recipient_profile_id
- notification type
- status

---

# 3. Notification UI System

The UI must provide operational tools for messaging and reporting.

## Templates Manager

Allows administrators to create and edit message templates.

Capabilities:

- template creation
- channel selection
- language selection
- variable configuration
- template preview

:contentReference[oaicite:2]{index=2}

---

## Compose Message Screen

Allows users to send messages manually.

Capabilities:

- single recipient messaging
- segmented recipient selection
- role-based targeting
- campus filtering
- channel selection
- fallback order
- message scheduling
- deep link configuration

:contentReference[oaicite:3]{index=3}

---

## Broadcast Console

Allows large broadcast communication.

Capabilities:

- role targeting
- campus targeting
- class targeting
- schedule configuration
- recurring broadcasts
- delivery progress monitoring
- error inspection

:contentReference[oaicite:4]{index=4}

---

## Reports Dashboard

Provides delivery analytics.

Capabilities:

- date filtering
- channel filtering
- status filtering
- delivery success summary
- failure breakdown
- drilldown by notification

:contentReference[oaicite:5]{index=5}

---

## Recipient Preferences

Allows users to configure notification preferences.

Capabilities:

- channel opt-in/out
- preferred delivery channel order
- do-not-disturb window

:contentReference[oaicite:6]{index=6}

---

## Circular Acknowledgement

Supports acknowledgement workflows.

Capabilities:

- recipient acknowledge button
- admin acknowledgement tracking
- acknowledgement status reporting

:contentReference[oaicite:7]{index=7}

---

# 4. Notification Workflows

## Attendance Reminder Workflow

1. Reminder rule configured at institution or campus level.
2. System schedules reminder relative to attendance deadline.
3. Reminder triggered for teachers before deadline.
4. If deadline missed, overdue alert sent to:
   - teacher
   - principal
   - campus admin
5. Delivery status tracked per channel.

:contentReference[oaicite:8]{index=8}

---

## Parent Pickup Workflow

1. Parent pickup rule configured.
2. System evaluates timetable/event schedule.
3. Notification triggered before pickup slot.
4. Notify:
   - parents
   - front desk
   - security (if configured)

:contentReference[oaicite:9]{index=9}

---

## SOS Workflow

1. Authorized actor triggers SOS alert.
2. System creates SOS record.
3. Urgent communication thread created.
4. Fan-out alerts sent to:

- parents
- front desk
- security
- administrators

5. SOS lifecycle tracked:

OPEN  
ACKNOWLEDGED  
CLOSED  
CANCELLED  

6. All actions logged with audit trail.

:contentReference[oaicite:10]{index=10}

---

# 5. Notification Policy Hierarchy

Notification behavior follows strict precedence.

1. Feature flag gate
2. Software-level policy
3. Institution-level policy
4. User preferences

User preferences only apply when allowed by institutional policy.

:contentReference[oaicite:11]{index=11}

---

# 6. Delivery Strategy

Notification delivery must follow this strategy.

1. Create queue entries for each recipient and channel.
2. Worker reads queue entries.
3. Worker dispatches message.
4. Worker updates status.

Status transitions:

PENDING → SENT  
PENDING → FAILED → RETRYING  

Retries must follow configured retry policies.

:contentReference[oaicite:12]{index=12}

---

# 7. Channel Fallback Strategy

Channel fallback must follow priority order.

Default priority:

Push  
In-app  
Email  
SMS  
WhatsApp

Fallback should occur when:

- delivery fails
- channel disabled
- user preference blocks channel

---

# 8. Message Payload Design

Payloads must be minimal.

Queue entries should store:

- template ID
- recipient ID
- entity reference

Workers should fetch required data dynamically.

Sensitive data must never be embedded in payloads.

---

# 9. Tenant Isolation

All notification records must include:

- institution_id

Broadcast targeting must ensure:

- recipients belong to same institution
- cross-tenant recipients rejected

Communication threads must never mix tenants.

---

# 10. Rate Limiting and Abuse Protection

Messaging must protect against spam.

Rules:

- broadcast rate limits
- SOS trigger limits
- bulk messaging quotas
- duplicate detection

---

# 11. Audit and Compliance

All critical messaging actions must generate audit logs.

Audit events include:

- broadcast creation
- SOS trigger
- template modification
- reminder rule changes
- circular acknowledgement

Audit logs must include:

- actor user_id
- timestamp
- institution_id
- message type
- target audience

---

# 12. Reliability Requirements

Notification delivery must be reliable.

Requirements:

- retry strategy
- dead-letter queue
- monitoring metrics
- delivery status tracking
- queue backpressure protection

---

# 13. Non-Negotiable Notification Rules

All modules must:

- use notification queue
- avoid direct synchronous messaging
- respect tenant boundaries
- respect RBAC permissions
- respect user preferences
- log notification activity
- avoid sending sensitive data
