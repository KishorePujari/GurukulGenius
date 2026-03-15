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
