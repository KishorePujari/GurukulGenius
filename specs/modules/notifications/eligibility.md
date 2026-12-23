# Phase 77: notification eligibility
GET /v1/notifications/preferences resolves the authenticated profile, active role, tenant and campus. Return only applicable, feature-enabled, required or optional categories. PATCH accepts changed optional booleans; inaccessible or locked keys are skipped. No user-supplied target role. Audit changes without content.

Migration 184 adds eligibility to notification_catalog. Role lists constrain recipients; feature and permission requirements constrain self-service and targeted delivery. Role and module grants never replace event-specific recipient checks. New codes need a rule before appearing. Institution or software blocks and capability denials win. Duty alerts are required for staff, not family profiles. Explicitly optional categories retain personal preferences. Channel opt-outs cannot suppress required in-app alerts; do not force external channels or OS permissions.

Profile displays Required and Optional groups without codes. Communication channel administration is separate. Verify driver vs parent fees, teacher cover, disabled features, required policies, optional mutes and attempted direct writes.
