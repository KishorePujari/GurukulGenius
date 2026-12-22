# Phase 38: application security rollout

Apply migration 147_security.sql before shipping the API. Deploy the web bundle and API together, including packaged mobile web assets. Restart API processes and workers. Do not expose api/uploads through a proxy, web root or CDN; purge previously cached private objects. Keep the uploads volume available on the school worker that serves each institution. No physical files are moved.

## Configuration

Production requires NODE_ENV=production, a single exact HTTPS CORS_ORIGIN, AUTH_DEBUG_HINTS=false, DEMO_MODE_ENABLED=false and distinct JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and STUDENT_PII_SECRET values of at least 32 characters each. Preserve existing encryption keys: plan data migration before changing any key. Demo login OTP is development-only. Configure the web gateway via GG_API_ROOT before config.js or serve same-origin; query-string gateway overrides are ignored. Never put session tokens in URLs. Legacy clients must migrate before production cutover.

## Contracts and acceptance

- POST /v1/files/read accepts a bearer session and JSON {institutionId,path}. A successful request streams a non-cacheable attachment. A missing bearer returns 401; unavailable local files return 404. Gateway authentication may reject earlier. Only institution logo images use public static paths.
- Check authorized and unrelated family profiles, teacher assignments, campus restrictions, staff self-service and HR management. Check published, expired and draft notices against the selected audience. Review PRIVATE_FILE_READ audit events for resolved records. This is not a complete access log for malformed or unknown paths.
- Student invitations require the existing invitations permission plus invitations.student and both capability flags. The migration does not enable the student flag.
- Change a password with two devices signed in: the initiating session stays active; other access and refresh tokens stop working. Reset, account lock or deactivation revokes all. Profile deactivation or reassignment revokes sessions pinned to that profile.
- Run npm run typecheck, npm test, npm run check:capability-onboarding and the rollback-only scripts/check-people-import.ts from api against a disposable database.

## Remaining rollout checks

Inventory noncanonical student photos and legacy staff filenames before upgrade. Back up files and metadata; re-upload unsupported names using the owning record. Staff documents are bound by staff UUID and school, not by a separate document lifecycle registry. External provider links are outside the local file endpoint. Verify real file previews/downloads on Android and iOS and across regional gateways, proxy cache rules and revoked-session offline behavior before production. This does not certify every module's RBAC or replace an independent security review.
