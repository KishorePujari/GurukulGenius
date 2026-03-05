# Communication & Alerts API (Current)

## Base Routes
- Legacy/internal: `/v1/notifications/*`
- Product-facing: `/api/notifications/*`
- Templates alias: `/api/templates/*`
- Preferences alias: `/api/recipient_preferences/*`

## Key Endpoints

### Send Notification
`POST /api/notifications/send`
- Single/batch based on recipient filters.
- Supports `channels`, `priority`, `scheduledAt`, `requiresAck`, `templateCode/templateId`.

### Broadcast
`POST /api/notifications/broadcast`
- Role/profile/campus-targeted fanout.
- Creates `broadcast_jobs` + `notifications` rows.

### Notification Status
`GET /api/notifications/{id}/status?token=...`
- Returns core notification, channel delivery logs, acknowledgement state.

### Reports
`GET /api/notifications/reports?token=...&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD&status=&channel=&page=1&pageSize=20`
- Summary + paged detail rows.

### Templates
- `POST /api/templates` create/update
- `GET /api/templates?token=...` list
- `POST /api/templates/preview` render preview with variables

### Recipient Preferences
- `POST /api/recipient_preferences` upsert per profile
- `GET /api/recipient_preferences/{user_id}?token=...` read

### Delivery Callback
`POST /api/notifications/callbacks/delivery`
- Provider callback update for sent/delivered/failed.

### Acknowledge Circular/Notification
`POST /api/notifications/acknowledge`
- Recipient acknowledgement for `requiresAck` notifications.

## Security & Governance
- Tenant-safe by institution context from token.
- RBAC checked per operation.
- Notification audit records are persisted.
- Message sanitization masks Aadhaar/PAN-like patterns in outgoing text payload.

## Worker
- `processNotificationQueue()` in notification center service.
- `runNotificationRunner()` invokes queue processing.
- Supports fallback channel progression and exponential retry scheduling.
