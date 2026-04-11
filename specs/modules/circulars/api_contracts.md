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