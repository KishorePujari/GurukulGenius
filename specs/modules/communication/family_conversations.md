# Phase 74: Family conversations

## MVP-30B

For eligible teachers and parents, private alerts are required unless blocked by school or platform policy. The legacy direct preference is ignored. Only optional class discussions support mute and group opt-out. Pin/archive remain independent. New alert threads reference the family message internally; a chat read clears only its linked recipient inbox entry. Foreground clients reconcile via the inbox stream and the native foreground signal. Delivery, reading and push acceptance are separate events.

Push uses generic text. On tap, campuses and rooms accept an optional alertThread UUID. Resolve it against the authenticated recipient's inbox and audience, then recheck campus and current room membership. Never trust a room from a notification. Fall back to the list when offline or access has changed. A tap is not a read receipt. History includes the recipient's alertId for dismissing matching device notifications after reading. Android uses the Messages channel with a separate notification tag per message.

## MVP-30A

Messages uses the same assignment-derived rooms, not a second directory. Search names and current previews, filter, then tap a chat. Show quoted text only to recipients in the original audience. Keep individual group parents anonymous. Teacher reply settings and optional institution-local messaging hours are checked at send time. Explicit offline text sends and reads use the existing mobile workflow queue; drafts alone never send. Private files remain online only.

Migrations 239/240 add sender-scoped unique client IDs, same-room replies, delivery records, per-profile room settings, content-free inbox invalidations and optional school hours. Room settings never grant membership. Delivery records indicate receipt by the client, not proof of reading.

Unsent text is cached in the session vault for up to eight hours after editing. Restore only after authorized history loads. Files must be reattached after reload. Sending is explicit.
Notifications & Communication hosts a campus selector, private student/guardian/assigned teacher rooms and one group per section and teacher. No free-form recipient lookup. Require inbox access, direct messaging and communication.family; groups additionally require communication.family.group. Teacher opens discussion explicitly; default is teacher-only. Parents see anonymous parent labels in groups. Use private rooms for personal matters.

POST /v1/family/{campuses,rooms,history,send,read,file,preferences,discussion} with bearer, institutionId and (except campuses) campusId. Room keys come only from rooms. Page backwards by before; acknowledge only displayed ids. Show aggregate reads to authors. Personal campus alert switches supplement DIRECT_MESSAGE notification policy. No content in delivery queue or audit. No offline storage of private attachments.

Migration 180: encrypted messages and optional single file, audience snapshots, per-message receipts, campus preferences and room discussion policy. Check current links on every operation including downloads. Verify rejection of foreign scopes, unassigned profiles and restricted replies, preference suppression and receipt isolation in rollback tests.
