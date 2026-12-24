# Platform Health (Phase 40)

## Mobile change queue

GET /v1/sync-telemetry requires a bearer session and the same company software
management access as Platform Health. Scope is the active institution only.
Return counts of unexpanded events, unattempted deliveries, attempts 1-4
and final attempts (5), excluding expired work. Bound each queue scan to
10,001 entries and flag truncated results. Never expose recipients or tokens.
Show unavailable separately from zero. A queue snapshot is not proof of receipt.

## Phase 53: recovery

Apply migration 159 on monitoring storage. Deploy updated clients for round
reporting. Only consenting profiles in the affected device group refresh
diagnostics at five-minute intervals while visible. Eligibility is refreshed
on authenticated bootstrap. Different builds remain independent. A trial
requires fresh successful outcomes throughout observation. If there is
insufficient evidence, access remains restricted. See the Platform Settings
technical spec for recovery thresholds, stopping and expiry.

## Phase 50: automated rollout monitoring

Run monitor:worker in local or gateway mode with the same signing key as
the central API. Regional workers do not publish. Apply migration 154 to
central storage and 155 to monitoring storage after 151. The mobile
opt-in payload also carries the current bootstrap revision. Store only
the prior issue codes and timestamp for matched comparisons, subject to
the same seven-day purge. Counts represent profiles, not hardware.
The worker checks every 30 seconds. Stale checks, insufficient samples
and stopped reporting are not successful tests. See Platform Settings
technical spec for thresholds. Automatic reversals appear in revision
history, system audit logs and the existing incident queue. Review the
incident before manually increasing a percentage again.

## Phase 46: Device intelligence

Apply 151_device_intelligence.sql to the monitoring database before deploying
the API and monitor worker. In mobile Sync Center enable automatic diagnostics
per profile on this installation. On dashboard, resume and sync checks, a
regional POST /v1/sync-telemetry/device uses the active bearer profile,
institutionId and profileId. Send only platform, OS major (Android API level),
manufacturer group, build and fixed issue codes. No hardware ID, messages,
tokens in the payload, coordinates, stack traces or student data. Disable
to stop future submissions. Latest snapshot replaces prior reports across
devices for the same profile. Worker cleanup removes snapshots after 7 days.

GET /v1/monitoring includes company-only aggregate device cohorts from the
past 24 hours. Counts represent reporting profiles, not unique installations.
Three profiles reporting the same serious issue in one regional cohort trigger
the existing alert queue. Treat these self-reports as signals, not proof of
delivery failure, and never use them for authorization or automated sanctions.

Platform Settings > Platform Health is a read-only, company-wide operations view. It requires company scope and capability.software.manage on GET /v1/monitoring (central bearer session, no-store). This is not an institution report. No student records, exception messages, URLs or request bodies belong in telemetry. GET /v1/health and /v1/ready remain minimal public process and database probes.

## Run and configure

From api, apply migrations through 148_monitoring.sql, then npm run dev:all. For production run npm run monitor:worker as a supervised process independent of API and queue workers. Run one per monitored region. The dashboard refreshes every 30 seconds while visible. Allow up to 90 seconds for workers to start reporting.

- Set MONITOR_REGION to the same unique region identifier for the API, watchdog and workers at each deployment. Defaults to ROUTING_WORKER_CODE or LOCAL. Jobs with the same name in a region share a heartbeat: this measures group availability, not individual replica health.
- MONITOR_DATABASE_URL defaults to DATABASE_URL. For multiple databases point all producers and the central API at one protected monitoring database with the ops_* tables from migration 148. Use dedicated restricted credentials. Apply the queue indexes on the application databases only. The watchdog probes the local DATABASE_URL, not the monitoring connection. For a single shared application database, queue counts cover that database and must not be summed across regions.
- MONITOR_WORKERS defaults to notifications,fees. Add billing only if running npm run billing:worker in continuous mode. Set an empty string on API-only nodes. The billing process is not started by dev:all.
- Optional MONITOR_ALERT_URL: an operator-controlled HTTPS POST receiver. No third-party service is required. With no receiver, delivery means structured process log output. Events include region, problem, incident, phase and timestamps. Deduplicate by Idempotency-Key. Each alert is leased, retried after failures with exponential delays capped at 30 minutes and marked delivered on 2xx. Resolutions wait behind their opening event. Alert retries do not use the school notification queue.
- Independently schedule npm run monitor:health every minute per region after startup. Nonzero means missing or overdue watchdog/API telemetry, monitoring query failure or open incident. Alert on missed executions as well. Monitor /v1/ready from outside the deployment and run npm run backup:health separately. A stopped host cannot alert on itself. Monitoring storage outages are logged and trigger a best-effort HTTPS warning at most once per five minutes, not a durable incident while the store is offline.

## Interpretation and response

The API flushes 15-second histograms, grouped 5xx codes and process RSS. The five-minute P95 is the upper bound of the first bucket reaching 95%, not an interpolated value. The last reported API process supplies memory usage. Finished requests include probes but exclude SSE. Failed telemetry writes do not block user requests; samples may be lost. This is aggregate HTTP error tracking, not exception tracing.

The watchdog evaluates every 30 seconds. Escalate for a missing API sample (>75s), local DB or queue query failure, at least 1,000 due deliveries (count capped at 10,000), P95 above 2s with at least 20 requests, or at least three 5xx responses comprising 5% or more. A failed latest job run or expired heartbeat opens a job incident. Inspect last failure and cumulative failures for transient errors between polls. Check connectivity, capacity, provider status and job logs before restarting or replaying work. A subsequent healthy evaluation resolves the incident automatically. The dashboard flags watchdog data older than two minutes.

Metrics expire after 24 hours; resolved incidents with delivered events expire after 30 days. The dashboard shows at most 100 incidents, open first. Never purge pending alerts to clear a health warning.

## Acceptance

Run npm test and npm run typecheck. Run npx tsx scripts/check-monitoring.ts with a local test database and schema creation permission; it creates and removes a synthetic schema. With playwright-core and Chrome available, node scripts/check-monitoring-ui.cjs checks responsive layout and access revocation. In staging, stop a required worker beyond its heartbeat allowance, confirm one open alert, restart it and check resolution. Verify receiver retries and external host alerts before enabling production paging.
