# Security Model

The Gurukul Genius platform handles sensitive educational, financial, and personal data.

Security is a core platform requirement and must be enforced across:

- APIs
- data storage
- background jobs
- communication systems
- UI rendering
- infrastructure configuration

This document defines mandatory security rules for all modules.

---

# 1. Sensitive Data Rules

Sensitive data includes:

- Aadhaar numbers
- PAN numbers
- passport numbers
- bank account numbers
- salary data
- personal phone numbers
- home addresses
- medical information
- government-issued IDs

Rules:

- Aadhaar and other government IDs must be encrypted at rest
- sensitive fields must never be stored in plaintext
- sensitive values must be masked in UI by default
- full values require explicit access permission
- access must capture reason and generate audit logs

Example masked display:

Aadhaar → `XXXX XXXX 1234`

---

# 2. Encryption Standards

Sensitive data must use strong encryption.

Recommended standards:

- AES-256 encryption for stored sensitive fields
- bcrypt hashing for passwords
- secure key storage outside application code

Rules:

- encryption keys must not be stored in source code
- secrets must be managed using environment configuration or secret managers
- encrypted fields must be decrypted only when absolutely required

---

# 3. Authentication Security

All protected APIs must require authentication.

Authentication model:

- JWT tokens
- session validation
- refresh token mechanism

Token must include:

- user_id
- role
- institution_id
- session identifier

Rules:

- tokens must expire
- refresh tokens must be validated
- tokens must be invalidated on logout
- expired tokens must not be accepted

---

# 4. API Security Controls

All APIs must implement the following controls.

## Input Validation
All inputs must be validated.

Validation must occur:

- at route boundary
- before DB operations

Rules:

- reject invalid payloads
- enforce type safety
- sanitize user input
- reject unexpected fields

## Authorization
RBAC validation must occur before executing business logic.

Example:


if (!hasPermission(user, "students.update")) {
throw RBAC_DENIED
}


## Tenant Isolation
All queries must enforce tenant filtering.

Example:


WHERE institution_id = ?


---

# 5. Transport Security

All communication must use secure transport.

Rules:

- HTTPS required for all APIs
- TLS encryption required
- insecure HTTP requests must be rejected
- cookies must use secure flags where applicable

---

# 6. Rate Limiting

Critical endpoints must enforce rate limits.

Examples:

Login  
OTP request  
Password reset  
SOS alerts  
Bulk messaging  

Suggested limits:

- OTP requests → 5 per minute
- login attempts → 10 per minute
- SOS triggers → limited to prevent abuse

Rate limiting must protect against brute-force attacks.

---

# 7. Secret Management

Secrets must never be stored in source code.

Examples:

- database credentials
- API keys
- encryption keys
- messaging service tokens

Rules:

- store secrets in environment variables or secret manager
- restrict access to secrets
- rotate secrets periodically

---

# 8. Communication Security Rules

Communication systems must protect sensitive data.

Rules:

- no Aadhaar/PAN/PII payloads in SMS templates
- no government ID data in WhatsApp/email templates
- message templates must contain only minimal information
- notification payloads should include only summary fields

Example safe notification:


Homework posted for Class 8A


Example unsafe notification:


Rahul Sharma Aadhaar 1234-5678-9012 absent today


Forbidden.

---

# 9. Notification Queue Security

Notification queues must store minimal payload data.

Rules:

- include entity IDs instead of full objects
- worker should fetch necessary data securely
- payloads must not contain sensitive fields
- retry logs must not expose private data

---

# 10. File Storage Security

File uploads must be secured.

Examples:

- student documents
- staff certificates
- ID proofs
- leave attachments

Rules:

- store files in secure storage
- generate signed URLs for temporary access
- validate file type and size
- prevent direct path access

Metadata stored in DB must include:

- file_name
- mime_type
- file_size
- uploaded_by
- uploaded_at

---

# 11. Audit Requirements

Sensitive operations must generate audit logs.

Audit logs must include:

- actor user_id
- institution_id
- entity type
- entity ID
- action performed
- old value
- new value
- timestamp
- reason (if applicable)

Sensitive actions include:

- reading sensitive fields
- editing payroll data
- accessing government IDs
- permission changes
- attendance corrections
- fee adjustments

Audit logs must be immutable.

---

# 12. Data Export Security

Export operations must be restricted.

Rules:

- RBAC permission required
- tenant filtering enforced
- sensitive fields masked unless explicitly permitted
- export actions must be logged

Example exports:

- student lists
- attendance reports
- payroll summaries

---

# 13. Worker and Background Job Security

Background jobs must enforce security rules.

Examples:

- notification workers
- reminder schedulers
- report generation jobs

Rules:

- job payload must include tenant context
- worker must validate permissions where applicable
- worker must not bypass tenant filtering

---

# 14. Logging and Monitoring

All APIs must produce structured logs.

Logs should include:

- user_id
- endpoint
- request ID
- timestamp
- response status

Sensitive payloads must be masked.

Monitoring should detect:

- repeated login failures
- abnormal messaging behavior
- unusual API traffic

---

# 15. Access Control for Sensitive Fields

Sensitive fields require additional access checks.

Examples:

- salary data
- bank account details
- government ID numbers

Rules:

- role permission required
- reason capture required
- access must be logged

Example:


User accessed salary record with reason: Payroll verification


---

# 16. Immutable History Strategy

Certain data must never be overwritten.

Examples:

- payroll runs
- attendance history
- fee payment transactions
- communication logs

Instead:

- append history entries
- maintain audit trails

---

# 17. Breach Containment Principles

The system must be designed to minimize breach impact.

Rules:

- tenant isolation prevents cross-tenant exposure
- sensitive data encrypted
- limited PII in logs
- role-based access reduces blast radius

---

# 18. Non-Negotiable Security Rules

All modules must:

- encrypt sensitive data
- enforce RBAC
- enforce tenant isolation
- validate inputs
- use HTTPS
- avoid exposing PII in communications
- audit sensitive operations
- protect secrets
- follow secure storage practices