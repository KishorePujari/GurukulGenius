# API Standards

This document defines the API design standards for the Gurukul Genius platform.

All backend APIs must follow these rules to ensure:

- consistency
- scalability
- multi-tenant safety
- predictable client behavior
- compatibility across web/mobile/wrapper apps

---

# 1. API Versioning

All APIs must be versioned.

Base path:

/v1

Example:

GET /v1/students  
POST /v1/attendance/mark  
GET /v1/fees/invoices

Future versions must use:

/v2  
/v3

Backward compatibility must be maintained where feasible.

---

# 2. API Route Organization

Routes are organized by domain.

## Current Route Groups

- `auth.ts`
- `academics.ts`
- `attendance.ts`
- `institution.ts`
- `masters.ts`
- `students.ts`
- `hr-staff.ts`
- `notifications.ts`
- `templates.ts`
- `recipient-preferences.ts`
- `dashboard.ts`
- `fees.ts`
- `transport.ts`
- `security.ts`
- `support.ts`
- `bot.ts`

Future modules may add:

- `library.ts`
- `inventory.ts`
- `hostel.ts`
- `visitor.ts`
- `exams.ts`
- `lms.ts`

---

# 3. API Layer Responsibilities

## routes/*
Responsibilities:

- define endpoints
- validate request structure
- enforce authentication middleware
- return standardized responses

## services/*
Responsibilities:

- business logic
- RBAC validation
- tenant safety enforcement
- DB operations
- workflow orchestration

Routes must remain thin.

---

# 4. Authentication

All protected APIs require authentication.

Header:

Authorization: Bearer <token>

Token type:

JWT

Token must include:

- user_id
- role
- institution_id
- session metadata

Public APIs:

- login
- OTP verification
- password reset
- health checks

---

# 5. Tenant Context

Tenant context must be enforced for all data operations.

Rules:

- all queries must filter by `institution_id`
- campus-scoped entities must also filter by `campus_id`
- cross-tenant access only allowed for company roles

Example safe query:

SELECT * FROM students  
WHERE institution_id = ?

Tenant context should be derived from token/session, not client input.

---

# 6. Request Format

All requests must use JSON unless uploading files.

Example:

POST /v1/students

{
  "name": "Rahul Sharma",
  "class_id": 12,
  "admission_no": "GG-2025-001"
}

---

# 7. Response Format

All responses must follow this structure.

Success:

{
  "success": true,
  "data": {},
  "message": null
}

Failure:

{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "admission_no",
      "code": "REQUIRED"
    }
  ]
}

---

# 8. Pagination

List APIs must support pagination.

Request parameters:

page  
limit

Example:

GET /v1/students?page=1&limit=20

Response format:

{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 430
  }
}

---

# 9. Filtering

List APIs should support filtering via query parameters.

Example:

GET /v1/students?class_id=10&status=ACTIVE

Allowed filters should be documented per endpoint.

---

# 10. Sorting

Sorting parameters:

sort_by  
sort_order

Example:

GET /v1/students?sort_by=name&sort_order=asc

Allowed values:

asc  
desc

---

# 11. Error Handling

Error responses must be consistent.

Example:

{
  "success": false,
  "message": "Access denied",
  "error_code": "RBAC_DENIED"
}

Common error codes:

VALIDATION_ERROR  
RBAC_DENIED  
TENANT_SCOPE_ERROR  
NOT_FOUND  
DUPLICATE_RECORD  
INTERNAL_ERROR

---

# 12. Idempotent Operations

Operations that may be retried must be idempotent.

Examples:

- fee payment confirmation
- attendance marking batch
- message sending

Clients may include:

Idempotency-Key header.

---

# 13. Batch Operations

Batch endpoints are allowed for high-volume workflows.

Examples:

POST /v1/attendance/bulk-mark

POST /v1/notifications/broadcast

Batch operations must:

- validate each item
- return partial success information

---

# 14. File Upload APIs

File uploads must use multipart/form-data.

Example:

POST /v1/students/{id}/documents

Metadata should include:

- file_name
- mime_type
- uploaded_by
- uploaded_at

Actual storage may be external object storage.

---

# 15. Async Operations

Some operations are asynchronous.

Examples:

- notifications
- large report generation
- bulk imports

Response should indicate async processing.

Example:

{
  "success": true,
  "job_id": "abc123"
}

Clients may check job status.

---

# 16. Rate Limiting

Sensitive APIs should have rate limiting.

Examples:

- login
- OTP requests
- password reset

Suggested limits:

- 5 attempts per minute for OTP
- 10 login attempts per minute

---

# 17. Audit Headers

Requests must capture audit context.

Recommended headers:

X-Request-ID  
X-Device-ID  
X-Client-Type

These help track actions across systems.

---

# 18. Health and Diagnostics APIs

Internal endpoints required.

Examples:

GET /v1/health  
GET /v1/metrics

Used by monitoring systems.

---

# 19. Notification and Communication APIs

Notification APIs support:

- template management
- recipient preferences
- broadcast messages
- delivery tracking

Communication must support:

- in-app inbox
- push
- email
- SMS
- official WhatsApp

---

# 20. Attendance APIs

Attendance APIs include:

- attendance policy configuration
- attendance sessions
- attendance marking
- leave requests
- attendance corrections
- compliance monitoring
- attendance reporting

---

# 21. Master Data APIs

Master APIs provide catalog CRUD.

Examples:

- boards
- departments
- attendance statuses
- leave types
- fee categories
- asset categories

Master APIs are used to populate UI forms.

---

# 22. Security Requirements

All APIs must:

- validate input
- enforce RBAC
- enforce tenant boundaries
- log sensitive actions
- prevent mass data exposure

Sensitive data must never be returned unnecessarily.

---

# 23. Logging

All API requests must log:

- user_id
- endpoint
- timestamp
- request id
- success/failure

Sensitive payloads should be masked.

---

# 24. Non-Negotiable API Rules

All modules must:

- follow versioned APIs
- enforce tenant context
- enforce RBAC
- validate inputs
- support pagination
- return standardized responses
- log audit information
- avoid exposing sensitive fields