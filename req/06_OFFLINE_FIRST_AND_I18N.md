# 06 Offline-First and i18n

## Offline-First Principles
- critical daily flows must work offline where feasible
- sync later when network resumes
- show sync status clearly
- conflict resolution rules must exist

## Offline Priority Modules
- attendance
- homework draft/post
- student/staff lookup (limited cache)
- notifications inbox read cache
- fee collection draft intent if policy allows
- transport boarding/deboarding cache
- visitor gate entries (configurable)

## Sync Queue Fields
- operation_type
- entity_type
- entity_id_temp_or_real
- tenant_context
- payload
- status
- retry_count
- created_at
- last_attempt_at

## i18n Requirements
- runtime language switching
- downloadable language packs
- offline language packs
- institution-level default language
- user-level preferred language
- support English, Kannada, Telugu initially
