# Education OS Requirements Pack for Codex

This pack is the single source of truth for implementing a scalable, offline-first, multi-tenant Education Intelligence OS.

Supports:
- Schools
- Colleges
- Universities
- Training / coaching institutes

Codex should:
- read these files before implementation
- follow AGENTS.md at repo root
- preserve multi-tenant and RBAC rules
- implement feature flags
- keep mobile, tablet, desktop, Android shell, iOS shell, Windows shell, and Mac shell in scope

Suggested build order:
1. platform + auth gateway
2. tenant routing + access control
3. master data + institution/campus setup
4. student/staff master
5. attendance + timetable
6. communication + notifications
7. fees + accounting
8. transport + safety
9. LMS + AI tutor
10. analytics + AI assistant
