# Phase 39: regional recovery runbook

Run as a dedicated non-root operator in api/, not through a tenant endpoint or dev:all.
One job covers one entire PostgreSQL database and one matching local uploads tree, including all schools there. Use separate regions, credentials, volumes and keys for each placement. Back up gateway databases separately if they have a different schema; this tool requires the school schema. No automatic production failover.

## Provision

Install Node, the locked API dependencies, tar and matching PostgreSQL client and server binaries with pgcrypto. Test with `npm run backup:test` (isolated synthetic data, no project database). Create private directories on encrypted storage outside the checkout. Use a restricted environment file (0600) and set DOTENV_CONFIG_PATH to its absolute path, or inject environment variables directly. Do not provide application secrets to the backup account.

```dotenv
NODE_ENV=production
DATABASE_URL=postgresql://backup:REPLACE@db.example/school?sslmode=verify-full
PG_BIN=/usr/lib/postgresql/16/bin
BACKUP_REGION=india-west
BACKUP_UPLOADS=/srv/gurukul/api/uploads
BACKUP_DIR=/mnt/backup/local
BACKUP_REPLICA=/mnt/offsite/gg
BACKUP_SCRATCH=/mnt/encrypted-scratch
BACKUP_KEY_FILE=/etc/gg/recovery-v1.key
BACKUP_CONFIG_VERSION=release-39-secrets-v1
BACKUP_RETENTION_DAYS=14
```

- Use a direct connection, not a transaction pooler. Give read access to all objects including key lookup tables; do not grant production writes. Check the region-to-database and uploads mapping before enabling. Use the same major version for drills. On Mac the default binary directory is /Library/PostgreSQL/16/bin.
- Generate a new key once, e.g. `node -e "require('node:fs').writeFileSync('/etc/gg/recovery-v1.key',require('node:crypto').randomBytes(32),{flag:'wx',mode:0o600})"`. Escrow it separately with restricted access. Never replace a key needed by retained archives. For rotation use a new destination and keep old keys indexed by destination. Keep a separate versioned escrow of application encryption keys, configuration, database grants, release and routing inventory. The manifest stores the version label, not secrets.
- Pre-create all three storage roots. Require a real remote mount for BACKUP_REPLICA with independent snapshots/immutability and provider retention; block jobs if the mount is absent. Different directory names do not prove separate failure domains. Replication never prunes remote backups. Local retention is disabled by default; when enabled (minimum seven days) keep the latest two and last tested point. Reserve scratch space for decrypted dump, compressed files, expanded uploads and restored PostgreSQL including WAL.
- During writes PostgreSQL uses a consistent snapshot but uploads are a separate resource. Schedule in a quiet window, quiesce writers for strict consistency, or supply a coordinated volume snapshot. Changed file digests, links or missing upload directory fail the job. Only the configured upload tree is covered, not external URLs or object stores.

## Schedule and observe

Run `npm run backup:scheduled` once and `npm run backup:health`. Install [the hourly cron example](../api/scripts/recovery.cron.example) under one account per placement, adapting paths. Configure the host monitor for nonzero exits and missing heartbeats independently of the API. Cron is not installed by the application.

Each due cycle creates a custom-format dump and tar archive, streams both and a manifest through AES-256-GCM, verifies decryption, dump catalog and extracted content digest before atomic publication, then checks the replica. First run and weekly thereafter, a disposable local-socket PostgreSQL instance imports the dump and compares migration version/count and institution, account and student counts. Drills never start workers. Healthy cycles record .status.json. Inspect JSON events (ID, volume, verification/drill duration) and retain logs outside the host.

- Target full backup every 24 hours; recheck every 12 hours; drill every 168 hours, with hourly scheduling granularity. Health fails for a recorded failure or ages over 27/15/171 hours respectively. A healthy timestamp is not a fresh integrity check. For stricter data-loss limits add database point-in-time recovery and coordinated storage snapshots. Measure recovery time with realistic volumes before committing to an RTO.
- Manual commands: `npm run backup:create`, `npm run backup:verify -- ID`, `npm run backup:drill -- ID`. Verify/drill default to latest. These do not certify scheduled health. On failure preserve previous good points, inspect capacity, mount, key version, tool compatibility and logs; retry scheduled. If interrupted, confirm no jobs or temporary clusters are running before cleaning stale .lock, .pending-* and gg-check-* scratch directories. Protect partial plaintext outputs.

## Disaster drill or incident

1. Fence writers and disable outgoing network, notifications, payment jobs and callbacks. Record incident time, affected placements, selected point and approvals. On another isolated host stage a copy of the encrypted region directory under a writable private BACKUP_DIR. Recover the matching key and config version separately. Never mount the only copy read-write.
2. Verify the chosen ID and run `npm run backup:restore -- ID /private/recovery/new-point` using a new absolute directory with an existing private parent outside the app and archives. Never use an existing directory. Only trust a successful exit plus RECOVERY_COMPLETE. Failures can leave sensitive partial data; quarantine it. The output contains uploads, manifest.json and a stopped pgdata cluster. Sessions, OTPs and password-reset tokens are invalidated on restore.
3. Under the recovery OS account, create a private 0700 socket directory. Start with `pg_ctl -D /private/recovery/new-point/pgdata -o "-k /private/recovery/socket" -w start`. Connect locally with `psql -h /private/recovery/socket -U gg_recovery -d postgres`. Socket trust is for the isolated operator only. The imported database is postgres, not the original database name. No original roles, owners or grants are applied. Never expose this cluster or run the app as gg_recovery.
4. Validate schema, encoding/collation (drill uses UTF8/C), protected record decryption, attachment access and denials, tenant boundaries, balances and reconciliations. Review pending invitations, jobs, webhooks and duplicate delivery risks. Measure actual data loss and end-to-end recovery time. Stop with `pg_ctl -D /private/recovery/new-point/pgdata -m fast -w stop`.
5. For approved recovery, provision a clean production target with matching locale, extensions, least-privilege roles and TLS. Transfer the validated sanitized database and matching uploads together, restore application configuration and confirm routing in maintenance mode. Keep the previous placement fenced as rollback until sign-off. Re-enable traffic then workers only after reconciliation. Record evidence and resume verified backups. Securely retire scratch data after the drill.
