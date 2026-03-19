# Demo Data Protection

Demo mode must protect the integrity of shared demo data.

The recommended default is:
- real screens
- real navigation
- meaningful preloaded data
- non-persistent interactions
- blocked save on final write action

Users should be able to explore deeply without damaging the demo tenant.

---

# Current Implementation Status (Phase 1)

Implemented:
- Login entry includes **Try Demo Experience** button.
- Dedicated role picker screen: `web/demo_login.html`.
- Backend demo APIs:
  - `GET /v1/auth/demo/roles`
  - `POST /v1/auth/demo/start`
- Demo session metadata stored in auth payload:
  - `isDemo`
  - `demoRoleCode`
  - `demoRoleName`
  - `demoInstitutionCode`
- In-app persistent demo banner with actions:
  - Switch Role
  - Reset Demo (session UX reset)
  - Exit Demo

Security rule implemented:
- **Company roles are excluded from demo mode**:
  - `COMPANY_CEO`
  - `COMPANY_ASSOCIATE`

Not yet implemented (planned next):
- Global backend write-block enforcement (`DEMO_WRITE_BLOCKED`) across all write APIs.
- Demo loading animation screen.
- Guided tour overlays and conversion prompts.
- Full analytics funnel for demo interactions.
