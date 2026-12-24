# Phase 42: API and web release gates

Deployment instructions below are historical. Use [Phase 98](phase-98-staging.md) for promotion and rollback.

## Local validation

Use current Node 24 LTS (at least 24.12 for the locked Firebase dependency), Chrome, tar and PostgreSQL 16 including pgcrypto. Run as a non-root user in api/, preferably in a clean checkout. npm ci replaces node_modules; do not run it over local dependency edits. Set PG_BIN to the PostgreSQL binaries directory if not on PATH. Mac default: /Library/PostgreSQL/16/bin.

```sh
npm ci
npm run typecheck
npm test
npm run test:release
npm run backup:test
npm run test:ui
npm run release:pack
```

test:release creates a throwaway cluster with a private Unix socket. It applies migrations through 010, then the four baseline catalogs from sql/seeds/001 through 004, then the remaining migrations and a second pass. Do not replay baseline seeds on configured schools. Migration replay checks tracking, not reversal. The fresh database does not use demo accounts. Two synthetic schools and three accounts exercise login, bootstrap, draft, publish, parent visibility, cross-school list/detail/archive denial, archive and logout against the real Express gateway. Broader transaction and monitoring regressions follow. The browser suites use simulated API responses, not a live payment gateway or native devices. No production database is required.

The release tarball is built from a new TypeScript output directory, selected runtime scripts, API source, migrations, package manifests and web assets. Never deploy local dirty builds: RELEASE identifies the checked-out commit, not uncommitted edits. SCHEMA is the latest migration filename, not proof of compatibility. CI verifies SHA-256, installs the package from its lockfile and checks liveness. Checksums detect corruption, not artifact provenance; trust only this workflow's approved build.

## Production prerequisites

Pull requests and pushes run tests on hosted runners. Only manual dispatch from a protected default branch can deploy. A manual rollback skips build/test to avoid blocking incident recovery. The repository variable GG_DEPLOY_ENABLED must equal true. Leave it unset until all prerequisites are verified on staging:

1. Require passing api-quality-gates and reviews on the default branch. Configure the production environment with required reviewers, no self-approval, restricted deployment branches and a dedicated Linux runner labeled gg-production. Restrict the runner group to the trusted deployment workflow; never run PR code on this host. Install Node 24.12+, npm, GNU tar and sha256sum. The runner needs access to locked dependencies. Use an unprivileged account.
2. Configure GG_DEPLOY_ROOT (default /srv/gg) and GG_DEPLOY_PORT (default 3000). Provision releases/<commit>/ containing an initial verified release and dependencies. Create current as a symlink to it, shared/uploads as the persistent data volume and api/uploads in the initial release as a symlink to that volume. Keep secrets, logs and backups outside release directories. Serve current/web via the reverse proxy and start API and workers with current/api as working directory. The new release-aware /v1/ready must report the initial SHA before enabling automated upgrades.
3. Provide mandatory executable host hooks under hooks/. preflight receives absolute candidate and current directories. Fail closed unless backup:health passes, the schema is compatible with BOTH releases, secrets and volume are present, and maintenance/draining is arranged. Apply reviewed additive schema changes separately. The switch never runs migrations. restart takes no arguments and must reload API, web and all enabled workers, check worker startup and exit nonzero on failure. Both hooks must be idempotent and finish within 90 seconds. No hooks or production credentials ship in the artifact.
4. Test rollback in staging. Use Release gates > Run workflow > deploy. The candidate comes from the same run, never an arbitrary URL. A deployment lock prevents simultaneous switches. The existing API must be ready first. On a failed restart or wrong/missing readiness SHA the switch restores current, restarts and verifies the former release; the job remains failed. On success previous points to the former release. Retain at least both directories. A failed activation may leave an inactive candidate; inspect and quarantine it before retrying that SHA. To go back after a successful rollout, dispatch rollback. Do not reuse a candidate directory or manually overwrite the active tree.
5. Verify login, school context, read-only workflows, uploads, asset version, watchdog, queue lag and error rates before resuming traffic. The switch checks the local API database/readiness and SHA, not all external dependencies. For a fleet, coordinate one placement at a time outside this single-host workflow.

## Interruption and data safety

On crash, cancellation or failed fallback, fence traffic and workers. Confirm no deployment or hooks are running before clearing a stale .deployment lock. Compare the running readiness SHA, current and previous symlinks, RELEASE markers and last successful deployment history. If interrupted between pointer updates, previous may still be an older release. Select the verified compatible prior directory, restart, verify readiness and reconcile pending payments and jobs. Do not roll back the database automatically or replay external side effects. Use expand/contract schema changes; defer destructive migrations until old builds are retired. For data loss follow the [recovery runbook](phase-39-recovery.md).
