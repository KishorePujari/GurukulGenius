# Digital Notice Board API Contracts

Implemented route: POST /v1/notices/receipt accepts the session token,
institutionId, noticeId, revision and action (read or acknowledge).
GET /v1/notices returns readAt, acknowledgedAt, requiresAcknowledgement
and revision; engagement totals are restricted to managers. Receipt
replays retain the first timestamps. A changed message needs a fresh receipt.
Offline workflow batches use op=notice and revalidate membership, expiry,
role and revision. Never mark an unsent acknowledgement as confirmed.

Mobile saved previews use POST /v1/sync-telemetry/download with notices
revisions. Only active, unexpired publications addressed to the profile,
active role or all recipients within campus scope qualify. No management drafts.

Base:
`/v1/notice-board`

## Notices
- GET /notices
- POST /notices
- GET /notices/{id}
- PUT /notices/{id}
- PATCH /notices/{id}/publish
- PATCH /notices/{id}/unpublish
- DELETE /notices/{id}

---

## Audience
- POST /notices/{id}/audience

---

## Attachments
- POST /notices/{id}/attachments

---

## Delivery
- GET /notices/{id}/delivery

---

## Read / Acknowledge
- POST /notices/{id}/read
- POST /notices/{id}/acknowledge

---

## Analytics
- GET /analytics
- GET /notices/{id}/analytics

---

## Display
- GET /display/{screenCode}
