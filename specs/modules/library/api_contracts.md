# Library API Contracts

Base:
`/v1/library`

## Catalog

### GET /catalog
List catalog items.

### POST /catalog/upsert
Create or update catalog item.

### GET /catalog/{id}
Get catalog item detail.

---

## Copies

### GET /catalog/{id}/copies
List copies for catalog item.

### POST /catalog/{id}/copies/upsert
Create or update copy.

### PATCH /copies/{copyId}/status
Update copy status.

---

## Issue / Return / Renew

### POST /issues/issue
Issue a book copy.

### POST /issues/return
Return a book copy.

### POST /issues/renew
Renew an issued book.

### GET /issues
List issue records.

---

## Reservations

### GET /reservations
List reservations.

### POST /reservations/create
Create reservation.

### POST /reservations/cancel
Cancel reservation.

### POST /reservations/fulfill
Fulfill reservation when copy becomes available.

---

## Fine Policies / Fines

### GET /fine-policies
List fine policies.

### POST /fine-policies/upsert
Create or update fine policy.

### GET /fines
List fines.

### POST /fines/waive
Waive or adjust fine where permitted.

---

## Digital Library

### GET /digital-resources
List digital resources.

### POST /digital-resources/upsert
Create or update digital resource.

### GET /digital-resources/{id}
Get digital resource detail.

---

## Reading Progress / Recommendations

### GET /reading-progress/{studentId}
Get reading progress.

### POST /reading-progress/upsert
Create or update reading progress.

### GET /recommendations/{studentId}
Get reading recommendations.

---

## Reports

### GET /reports
Return library report payloads/exports.