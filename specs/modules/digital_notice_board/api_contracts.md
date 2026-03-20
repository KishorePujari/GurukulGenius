# Digital Notice Board API Contracts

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