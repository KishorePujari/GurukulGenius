# Phase 74: Family conversations

Unsent text is cached in the session vault for up to eight hours after editing. Restore only after authorized history loads. Files must be reattached after reload. Sending is explicit.
Notifications & Communication hosts a campus selector, private student/guardian/assigned teacher rooms and one group per section and teacher. No free-form recipient lookup. Require inbox access, direct messaging and communication.family; groups additionally require communication.family.group. Teacher opens discussion explicitly; default is teacher-only. Parents see anonymous parent labels in groups. Use private rooms for personal matters.

POST /v1/family/{campuses,rooms,history,send,read,file,preferences,discussion} with bearer, institutionId and (except campuses) campusId. Room keys come only from rooms. Page backwards by before; acknowledge only displayed ids. Show aggregate reads to authors. Personal campus alert switches supplement DIRECT_MESSAGE notification policy. No content in delivery queue or audit. No offline storage of private attachments.

Migration 180: encrypted messages and optional single file, audience snapshots, per-message receipts, campus preferences and room discussion policy. Check current links on every operation including downloads. Verify rejection of foreign scopes, unassigned profiles and restricted replies, preference suppression and receipt isolation in rollback tests.
