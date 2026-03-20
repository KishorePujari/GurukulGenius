# File Storage Abstraction Plan (Provider-Agnostic)

## Purpose

Standardize attachment/media storage so application code remains unchanged when hosting/storage provider changes (local disk, AWS S3, GCS, etc.).

This plan applies to:
- homework attachments/submissions
- student/staff photos
- institution logos
- attendance leave attachments
- future document-heavy modules

---

## Current Gap Summary

Current implementation mixes direct URL/path storage in business tables (for example `profile_photo_url`, `logo_url`, `attachment_path`) with module-specific upload logic.

Risks:
- provider lock-in to URL format
- migration complexity when domain/bucket/provider changes
- repeated module-level file handling logic
- weak consistency across modules

---

## Target Design

### 1) Canonical storage identity

Store file identity as provider-agnostic metadata:
- `file_key` (canonical object key/path)
- `file_name`
- `mime_type`
- `file_size_bytes`
- `checksum_sha256`
- `storage_provider` (`LOCAL_FS`, `S3`, `GCS`)
- `bucket_name` / `container_name` (nullable for local)
- `version_id` / `etag` (nullable)

Do **not** use provider URL as source-of-truth in business tables.

---

### 2) Storage adapter contract

Backend service interface:
- `putObject(input): { fileKey, checksum, etag? }`
- `deleteObject(fileKey)`
- `copyObject(sourceKey, targetKey)`
- `exists(fileKey)`
- `getReadUrl(fileKey, ttlSeconds?)`
- `getUploadUrl(fileKey, ttlSeconds?)` (optional direct upload mode)

Provider implementations:
- `LocalFsStorageAdapter` (normal file storage, default for dev/small installs)
- `S3StorageAdapter`
- `GcsStorageAdapter`

---

### 3) Unified attachment service

All modules call one internal file service (`FileService` / `AttachmentService`).
Module code must not call provider SDK directly.

Benefits:
- single validation and antivirus hook point
- consistent naming/versioning
- one place for signed URL and security policy

---

### 4) Runtime provider selection

Environment-driven:
- `FILE_STORAGE_PROVIDER=LOCAL_FS|S3|GCS`
- `FILE_STORAGE_BASE_PATH` (for local)
- `FILE_STORAGE_BUCKET` (for cloud)
- provider credentials from env/secret manager

No UI code change required when provider changes.

---

## Data Model Standard

### Option A (preferred)

Create a central `files` table:
- `id`
- `institution_id`
- `campus_id nullable`
- `module_code`
- `entity_type`
- `entity_id`
- `file_key`
- `file_name`
- `mime_type`
- `file_size_bytes`
- `checksum_sha256`
- `storage_provider`
- `bucket_name nullable`
- `version_id nullable`
- `is_active`
- `created_by`
- `created_at`
- `updated_at`

Business tables store `file_id` references.

### Option B (transitional)

Keep module document tables, but replace `file_url` with:
- `file_key`
- metadata columns above

---

## URL Handling Rule

Never persist public URLs as source-of-truth.

Read flow:
1. App asks API for file.
2. API resolves storage metadata from `file_key` / `file_id`.
3. API returns temporary read URL or streams file.

This keeps UI/provider decoupled.

---

## Security Rules

- Sensitive documents require permission checks before URL generation.
- Signed URLs must be short-lived.
- Access to sensitive file types must be audit-logged.
- Optional malware scan hook before file becomes active.
- PII files should support encryption-at-rest policies per provider.

---

## Rollout Strategy (No-Break)

### Phase 1: Introduce abstraction
- add adapter interface + LocalFS/S3/GCS adapters
- keep existing fields working
- start writing metadata for new uploads

### Phase 2: Dual read/write
- write both legacy URL and new key metadata
- reads prefer new metadata; fallback legacy URL

### Phase 3: Backfill
- migrate existing URL/path rows to `file_key` + metadata
- checksum verify where possible

### Phase 4: Cutover
- remove legacy write path
- deprecate `*_url` storage in business tables

---

## Homework-Specific Standard

For homework attachments/submissions:
- use `attachment_file_key` / `submission_file_key`
- derive temporary read URL server-side
- support text-only submissions without file

---

## Acceptance Criteria

1. Same API/UI behavior across `LOCAL_FS`, `S3`, and `GCS`.
2. Provider switch requires only env/config changes.
3. No business table depends on provider URL as canonical source.
4. Existing attachments continue to open during migration.
5. Audit log exists for sensitive document access where required.

---

## Open Decisions

1. Central `files` table now vs module-level first.
2. Direct browser upload with signed URL now vs server upload only.
3. Antivirus integration phase.
4. Retention and archival policy per module.

