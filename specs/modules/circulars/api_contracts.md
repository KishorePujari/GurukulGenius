# Circular API Contracts

Base:
`/v1/circulars`

## Circulars
- GET /circulars
- POST /circulars
- GET /circulars/{id}
- PUT /circulars/{id}
- DELETE /circulars/{id}
- PATCH /circulars/{id}/publish
- PATCH /circulars/{id}/archive

---

## Attachments
- POST /circulars/{id}/attachments

---

## Audience
- POST /circulars/{id}/audience

---

## Delivery
- GET /circulars/{id}/delivery
- POST /circulars/{id}/remind

---

## Read / Acknowledge
- POST /circulars/{id}/read
- POST /circulars/{id}/acknowledge

---

## Responses
- POST /circulars/{id}/response
- GET /circulars/{id}/responses
- GET /circulars/{id}/response-summary

---

## Compliance
- GET /circulars/compliance
- GET /circulars/{id}/compliance

---

## Analytics
- GET /circulars/analytics
- GET /circulars/{id}/analytics

## MVP-25 additions
Existing /v1/circulars routes: GET list supports bucket (drafts, scheduled, approval, pending, completed). GET lookups returns authorized editor settings and optional directory results. POST upsert accepts sections, learners, groups, attachments and scheduling. POST publish accepts an ID and revision for approval/withdrawal or an administrator policy object. POST acknowledge accepts readOnly and studentId. GET :id/responses includes tracking rows, history and totals. Offline replay rechecks audience, deadline and revision.
