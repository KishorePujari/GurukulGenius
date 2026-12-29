# Communication API Contracts

Base:
`/v1`

## Unified Communication Page Support

### GET /v1/notifications/summary
Return inbox/reminder/SOS/broadcast summary cards.

### GET /v1/notifications/inbox
Return inbox list for current user.

### GET /v1/notifications/threads/{threadId}
Return thread detail with messages and participants.

### POST /v1/notifications/messages/send
Send direct or targeted message.

---

## Templates

### GET /v1/templates
List templates.

### POST /v1/templates/upsert
Create or update template.

### GET /v1/templates/{id}
Get template detail.

---

## Recipient Preferences

### GET /v1/recipient-preferences
Get current or filtered recipient preferences.

### POST /v1/recipient-preferences/upsert
Create or update preferences.

---

## Broadcasts

### POST /v1/notifications/broadcast
Create broadcast / segmented send.

### GET /v1/notifications/broadcasts
List broadcasts with delivery progress.

### GET /v1/notifications/broadcasts/{id}
Get broadcast detail and delivery stats.

---

## Reminder Rules

### GET /v1/notifications/reminder-rules
List reminder rules.

### POST /v1/notifications/reminder-rules/upsert
Create or update reminder rule.

### POST /v1/notifications/reminder-rules/run
Run reminder manually where allowed.

---

## Reports

### GET /v1/notifications/reports
Return delivery and ack summary.

### GET /v1/notifications/reports/{id}
Return detail drilldown.

---

## Circular Acknowledgement

### POST /v1/notifications/circulars/{inboxId}/acknowledge
Acknowledge circular.

### GET /v1/notifications/circulars/{id}/ack-report
Return pending/acked/rejected report.

---

## SOS

### POST /v1/notifications/sos
Raise SOS alert.

### GET /v1/notifications/sos
List SOS records.

### POST /v1/notifications/sos/{id}/acknowledge
Acknowledge SOS.

### POST /v1/notifications/sos/{id}/close
Close or cancel SOS.

## Family conversations (MVP-30A)

Bearer-authenticated POST under `/v1/family/`. Send institutionId and campusId for room actions. `rooms` returns current room previews, unread counts and settings; countOnly returns just the aggregate. `configure` takes room, pinned, muted and archived. `delivered` accepts room/ids or a batch of up to 100 room/id receipts. `send` accepts clientId (UUID), optional replyTo (message ID), text and optional supported file. `preferences` also accepts schoolHours ("get", null, or opens/closes HH:mm) for authorized school administrators. Offline workflow operations chat and chatRead replay through the same authorization path.
