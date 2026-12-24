# Phase 98: staging and controlled releases

## Database rehearsal

From the repository root on a developer machine with a local PostgreSQL admin
connection in api/.env:

```sh
npm --prefix api run staging:local:create
npm --prefix api run staging:local:migrate
```

Create is **once only**. It refuses existing names and creates gg_staging with a
non-superuser gg_staging_owner and private api/.env.staging.local. Keep that file
off source control. Run the migration command again for subsequent upgrades.
Use a clean shell without exported database or deployment variables. This is a
local database rehearsal, not a public gateway. Push and real payments stay off.

## Hosted staging

1. Follow [container infrastructure](phase-43-infrastructure.md) for a separate
   HTTPS gateway, regional placement, runners, PostgreSQL, backups, uploads and
   secrets. Do not share routing keys, storage, device registrations or DB roles.
   Install the current infra/hooks on each host. Use infra/runtime.env.example
   as a template outside the checkout. Keep staging access limited to testers.
2. Set DEPLOY_ENV=staging, NODE_ENV=production, GG_DATABASE_NAME ending in
   _staging and DATABASE_URL pointing to that exact database with verified TLS.
   Set NOTIF_PROVIDER_MODE=mock, BILLING_ALLOW_LIVE=false, sandbox payment keys
   only, and disable demo data. Use independent secrets from your secret store.
3. On an empty database, from a trusted checkout with the staging variables
   injected, run `npm --prefix api run staging:init`. This installs baseline
   catalogs and migrations, not demo schools. Create synthetic tenants and users
   through onboarding. If initialization is interrupted before binding, inspect
   the database before retrying; the initializer rejects unknown nonempty databases.
4. For an existing deployment, verify the target, back up and test restore,
   then run `npx tsx scripts/migrate.ts` from api/ with the correct injected
   variables before switching containers. Migration 187 records the database name
   and environment. Production uses DEPLOY_ENV=production and a non-staging name.
   Do not relabel a database to bypass a mismatch. Plan backward-compatible
   migrations: switching images back does not undo SQL.

## Mobile and push

Create a separate Firebase project ending in -staging. Register Android and iOS
as com.evervictus.gurukulgenius.staging. Add the staging Android certificate
fingerprint, enable Push Notifications for the staging Apple App ID and configure
APNs in that Firebase project. Put the downloaded client files only at:

- android/app/src/staging/google-services.json
- ios/staging/GoogleService-Info.plist

For hosted push set FIREBASE_PUSH=true and GOOGLE_CLOUD_PROJECT to the staging
project ID. Use a server identity authorized only in that project. Never ship
service-account credentials. Production must use a different project without
the -staging suffix.

On the signing Mac use a private environment with STAGING_ORIGIN and PILOT_ORIGIN
(distinct HTTPS gateway origins without trailing slash), GG_STAGING_PROJECT,
GG_PRODUCTION_PROJECT, STAGING_BUILD, STAGING_IOS_TEAM, STAGING_KEYSTORE
(absolute path), STAGING_KEY_ALIAS, STAGING_STORE_PASSWORD, STAGING_KEY_PASSWORD,
STAGING_ANDROID_CERT_SHA256 and PILOT_ANDROID_CERT_SHA256 (distinct 64-digit hex
fingerprints). Keep signing passwords out of command arguments and Git.

```sh
npm --prefix api run staging:check
npm --prefix api run staging:build
```

Use the outputs under ~/GurukulStaging for internal distribution. Confirm both
apps coexist with production, then test login, school switching, revoked access,
offline attendance, locked-screen sync and push delivery only to staging devices.
Mobile distribution is separate from server promotion: use the pilot build process
on the same approved commit for production, never publish a staging binary.

## Release approval

1. Protect the default branch. Configure GitHub staging and production environments
   with separate Linux runners labeled gg-staging or gg-production and
   gg-site-PLACEMENT (substitute the actual placement). Set GG_SITE_ROOT per
   environment. Require independent production reviewers and disable self-approval.
   Set repository variable GG_CONTAINERS_ENABLED=true; leave GG_PRODUCTION_ENABLED
   off until the release process is authorized.
2. Run the API CI workflow with container-stage for staging only. Review CI tests,
   migration rehearsal, container checks, HTTPS checks and the staged build summary.
   Record acceptance evidence against the build ID, placement and SHA-256.
3. To promote, enable GG_PRODUCTION_ENABLED=true and dispatch container-promote.
   This stages a **new** candidate. Recheck that exact candidate before approval.
   While production waits, set the **production environment secret**
   GG_APPROVED_CANDIDATE to BUILD_ID:PLACEMENT using the staging summary values,
   then approve. Do not use a repository secret. Production verifies the approval
   and the same image archive digest. Clear the secret after deployment.
4. Monitor readiness, workers, errors and queue depth. For a regression, dispatch
   container-rollback for the affected placement with the required approvals.
   Confirm the previous version and worker health. Use a separate reviewed data
   recovery plan if a schema or data change is incompatible.
