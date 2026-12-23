# Pilot Runbook

## 1. Prepare a single school

Name the school lead, release and support owners, rollback decision maker and window.
Record the environment, placement, build ID, test time and redacted evidence references
in the release ticket. Never include credentials, tokens or personal records.
Keep features outside the agreed pilot disabled. Do not seed production.

Run `npm test`, `npm run typecheck`, `npm run test:infra`, `npm run test:release`,
`npm run backup:test`, `npm run test:ui` and `npm run test:pages` from api.
The temporary databases and browser fixtures do not establish live readiness.

## 2. Prepare every deployment host

Follow [infrastructure setup](../../docs/phase-43-infrastructure.md) and
[recovery](../../docs/phase-39-recovery.md). Use separate staging and production
roots, data, uploads, provider accounts and secrets. Install the current
`infra/hooks/preflight` and `verify-jobs` verbatim with mode 0750 before deployment.
Use a private runtime.env (0600), six distinct secrets, PostgreSQL with
`sslmode=verify-full`, and trusted certificate chains. Do not substitute demo hosts.
Gateway jobs must include notifications. Supply Firebase application credentials
through an identity available inside the runtime or use live HTTPS push.
Verify real push delivery separately; a flag is not proof of credentials.

On the target runner with Node 24 and Docker Compose, from the checkout root:

```sh
export GG_ROOT=/srv/gg/staging
node infra/rollout.mjs review staging
# Only after deploying the expected build:
node infra/rollout.mjs review staging "${BUILD_ID:?set the CI build ID}"
```

Use the production root and production argument together on production runners.
The review is read-only. Correct each blocker and repeat. It checks host settings,
storage marker, hooks, worker key permissions, Compose syntax and backup evidence
(under one hour old, verification under 15 hours, drill under 171 hours,
production replicated). Confirm backup ownership and test a real isolated restore.
With a build ID it also requests only /v1/ready and /v1/monitoring over HTTPS.
The host must resolve its own site DNS and trust its certificate; configure
NODE_EXTRA_CA_CERTS for a private CA. Never disable certificate validation.

## 3. Deploy and accept

Apply reviewed additive migrations separately. Promote the same immutable image
through staging first. The controller checks host policy before deployment and
candidate HTTPS identity, security headers and anonymous denial before commit.
The latter runs after traffic switches; a failure invokes the existing recovery
path. Review open incidents, queue depth, job heartbeats and alert delivery.

Follow [school and device acceptance](../../specs/modules/instituion_onboarding/pilot.md).
In Platform Settings > Institution Readiness record seven references for the exact
release: school isolation, attendance/homework, Android, iOS, finance or verified
disablement, recovery and school approval. Reconcile all student and family links.
Do not launch with missing evidence or unresolved blockers. The CLI never approves
a school. After launch confirm teacher and parent access, push and queue drain.

## 4. Stop and recover

For incorrect data visibility, duplicate writes, unavailable login or failed
critical jobs, stop expansion and suspend the affected school if appropriate.
For a release regression use the protected container-rollback workflow for the
correct environment and placement. Verify the previous build, jobs and school
access. Never downgrade the database automatically. If recovery fails, isolate
ingress, preserve both slots and pending.json, and escalate to the release owner.
On a first launch there is no previous slot: keep ingress closed until repaired.
