# Homework Technical Spec

## Rules

- Validate a deadline only if supplied. Never infer a submission deadline from the publication date.
- submission must be linked to student
- evaluation must be audit logged
- resubmission policy enforced
- multilingual homework fields required:
  - `content_language_code` (required)
  - `secondary_language_code` (optional)
- unicode must be stored losslessly end-to-end
- transliteration is helper-only and must never overwrite stored source text silently
- submission attempt numbering required (`attempt_number`)
- late status computed from server time and `due_at` (not client clock)
- evaluation guard:
  - `marks_obtained <= max_marks` when max marks exists
  - evaluator identity must be stamped from token context

---

## Integration

- notifications for reminders
- LMS for quizzes
- Guru for assistance
- provider-agnostic file storage adapter for attachments:
  - local filesystem
  - S3-compatible
  - GCS-compatible
- attachment metadata canonical fields:
  - `file_key`, `storage_provider`, `bucket_name`, `version_id`, `mime_type`, `file_size_bytes`
  - URL must be treated as derived/access path, not primary key

---

## Performance

- pagination required
- caching for feed
- attachment upload must use async/streamed flow for large files
- transliteration suggestions must degrade gracefully when offline
