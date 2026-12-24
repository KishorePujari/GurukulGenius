# Digital Notice Board API Contracts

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
