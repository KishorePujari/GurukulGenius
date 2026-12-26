# Gurukul Genius Backend

For Docker, HTTPS, staging, regional placements and controlled container releases,
see the [Phase 43 deployment runbook](../docs/phase-43-infrastructure.md).

See [release gates and rollback](../docs/phase-42-release.md) for isolated regression
checks, packaging, deployment prerequisites and recovery.

See [performance and capacity](../docs/phase-41-performance.md) for pool sizing,
summary caching, local load tests and regional rollout checks.

For Platform Health, worker heartbeats and incident delivery, see the
[monitoring runbook](../specs/modules/dashboards/platform_health.md).

For encrypted regional database and upload backups, scheduled verification and isolated
restore tests, see the [Phase 39 recovery runbook](../docs/phase-39-recovery.md).

## Staff and student Excel imports

Install locked dependencies with npm ci. Apply migrations through at least 211 with
`npx tsx scripts/migrate.ts` **before** starting this API or regional workers. Existing
roster and contact queries also need the new columns and contact_index function. The runtime
role needs SELECT on contact_lookup_key; restrict it to the API role and back up the table.
Set STUDENT_PII_SECRET to a stable, privately generated secret of at least 32 characters
on all API instances. If already in use do not replace it: existing encrypted data depends
on it. If previously relying on JWT_ACCESS_SECRET as the student encryption fallback,
preserve the effective key or migrate existing encrypted values before changing it.
Do not log request bodies, SQL bind parameters or workbook contents.

Use Import Excel on Students or Staff Management, choose a campus and download the .xlsx
template. Select a board if prompted. Limits: one visible sheet plus generated Choices,
500 rows, 1 MiB, no formulas. Conflict rows are excluded. Reconcile them separately.
Set INVITE_WEB_ROOT to the public HTTPS directory containing activate_user.html.
MANUAL links are returned only once, never saved in import history. Verify recipients
privately. SMS requires INVITE_CHANNELS=SMS, a configured invitation provider and
the notifications worker. Do not log responses or share links in spreadsheets.
Run npm run test:intake:acceptance for isolated activation and workbook integration tests.
Confirmation atomically creates valid new rows and applies explicitly approved changes.
Identical rows are skipped. Run node scripts/check-reimport.cjs for browser checks.
In development run node --import tsx scripts/check-people-import.ts
against a database with a profile for a synthetic rollback-only check.

Fresh backend scaffold (reference-aligned with previous project structure).

## Structure
- `src/` application source
- `src/routes/` route handlers
- `src/services/` business services
- `src/middleware/` auth, rate-limit, audit middleware
- `src/jobs/` background runners
- `sql/migrations/` schema migrations
- `sql/seeds/` seed scripts
- `scripts/` utility scripts
- `docs/` runbooks/checklists
- `uploads/` runtime uploads

## Run (after install)
```bash
npm install
npm run dev:all
```

Run from `api/` after configuring `.env` and applying migrations. This starts the
API, notifications and invitations worker, and fee payment worker. Use a local
development database: workers process queued jobs immediately. Stop any existing
copies first. Press Ctrl+C once to stop all three. An unexpected service exit
stops the group and returns a nonzero exit code.

For API only, use `npm run dev`. Subscription billing remains a separate
`npm run billing:worker` process.
