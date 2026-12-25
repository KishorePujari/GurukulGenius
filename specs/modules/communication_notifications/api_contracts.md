# Communication & Notifications — API Contracts

## Notifications base
Base: `/v1/notifications`

### Core
- `GET /status`
- `GET /catalog`
- `GET /health`

### Preferences and policies
- `GET /preferences`
- `PATCH /preferences`
- `GET /institution/policies`
- `PUT /institution/policies`
- `GET /software/policies`
- `PUT /software/policies`
- `POST /recipient_preferences`
- `GET /recipient_preferences/:userId`

### Inbox/thread
- `GET /inbox`
- `GET /thread/messages`
- `PATCH /thread/read`
- `POST /thread/send`

### Delivery and operations
- `PUT /device-token`
- `GET /reminder-rules`
- `PUT /reminder-rules`
- `POST /reminder-rules/run-now`
- `POST /sos/send`
  - Select an authorized campus. The default audience is campus responders
    and, for a selected student, linked parents. PARENT is never a campus broadcast.
    Explicit profile IDs must be eligible responders or linked parents.
    The queued alert is generic; open the authorized thread to read the message.
  - Inbox totals, previews and read updates require active participation in the
    current institution and an accessible campus (or an institution-wide thread).
    A removed participant cannot continue reading a thread through an old inbox row.
- `POST /send`
- `POST /broadcast`
- `GET /reports`
- `POST /acknowledge`
- `GET /:id/status`
- `POST /callbacks/delivery`
- `POST /scenarios/run-now`
- `POST /queue/process`

## Templates base
- `/v1/templates`: `POST /`, `GET /`, `POST /preview`

## Recipient preferences base
- `/v1/recipient-preferences`: `POST /`, `GET /:userId`
