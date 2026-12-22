# Phase 41: performance and capacity

## Operating procedure

Apply 149_performance.sql before starting updated API or monitoring processes. If using a dedicated monitoring database, apply the ops_samples column addition there too. The normal transactional index builds may block writes; for large installations pre-build equivalent named indexes concurrently one at a time outside a transaction, validate that each is valid, then apply the migration. Measure write cost and disk headroom. Roll out one region first.

- Set DB_POOL_MAX per Node process (default 10), DB_POOL_CONNECT_MS (5000), DB_POOL_IDLE_MS (30000). DB_STATEMENT_TIMEOUT_MS defaults to 0, leaving server policy intact. Use a separate configuration for migrations, imports and batch jobs; validate error handling before enabling a statement timeout. Raising the pool is not a fix for saturated database CPU.
- DATABASE_LISTEN_URL defaults to DATABASE_URL. Use a direct or session-pooled URL for LISTEN if application traffic uses a transaction pooler. These connections stay open. Use connection budgets for every deployment including rolling upgrades and disaster failover.
- Platform Health shows busy connections and the five-minute peak of sampled waiters. Samples are taken every 15 seconds; short spikes may be missed. Busy/max is from the most recent reporting API instance, not the regional total. The watchdog flags waiting >= pool limit. Correlate with latency, HTTP errors, DB CPU and I/O before increasing replicas.
- Attendance compliance caches only after scope checks, for 15 seconds by institution, authorized campus set and month; Refresh requests a fresh read. Executive KPIs use the authorized data slice and a 60-second lifetime. Each process coalesces same-key reads and holds up to 128 entries per cache, limited to 8 and 16 MiB of serialized content respectively, not heap limits. Replicas expire independently. Authentication, permission decisions, payments, and inbox counters are not cached.

## Reproduce locally

Run in api with a disposable local development database, not production. Run npm test, npm run typecheck and the rollback integration script first. npm run perf:load creates and drops a randomly named schema, requires CREATE SCHEMA, and uses synthetic data only. It pairs session lookup and inbox counts on a single lease. It does not simulate application authentication or writes. Use a plain loopback DATABASE_URL without options.

```sh
ROWS=100000 REQUESTS=1000 CONCURRENCY=25 DB_POOL_MAX=10 npm run perf:load
npm run perf:capacity
```

For HTTP, start a local development API, use a temporary demo session and inject PERF_TOKEN via a private environment, not a URL or CLI argument. Run `PORT=3000 REQUESTS=100 CONCURRENCY=5 npm run perf:http` then log out and unset PERF_TOKEN. Only loopback GET /v1/auth/me/bootstrap is exercised. The script fails for errors, short runs or p95 >= 2 seconds.

Local observation, PostgreSQL 16, 100,000 synthetic sessions and inbox rows, one hot inbox with 1,000 threads, 1,000 paired operations at 25 concurrent clients and 10 connections, warm-up on each side:

| Configuration | P50 ms | P95 ms | P99 ms | Paired operations/s |
| --- | ---: | ---: | ---: | ---: |
| Before 149 indexes | 23.61 | 29.36 | 31.97 | 1,045 |
| After 149 indexes | 2.57 | 6.49 | 8.37 | 8,261 |

Same SQL on both sides, not a comparison of old and new application versions. Short runs are sensitive to cache warmth and hardware. A separate loopback Express gateway and auth-router smoke test with one demo parent, five concurrent clients and 100 successes had p50 9 ms, p95 26 ms, p99 50 ms, zero failures. Neither result establishes sustainable production capacity.

## Planning by placement

Illustration: 10% active, 6 HTTP requests per active user per minute, 2x bell-time burst, 70% target utilization. These are assumptions, not measured school behavior.

| Registered | Active | Peak requests/s | Provisioned target/s |
| ---: | ---: | ---: | ---: |
| 1 lakh | 10,000 | 2,000 | 2,858 |
| 5 lakh | 50,000 | 10,000 | 14,286 |
| 10 lakh | 100,000 | 20,000 | 28,572 |

Use USERS, ACTIVE_SHARE, REQUESTS_PER_MINUTE, BURST and TARGET_UTILIZATION to model each region. Set API_RPS only after measuring sustainable mixed traffic per process on matching infrastructure. Without it API_PROCESSES defaults to one for connection budgeting only. With it, process count is ceil(target RPS / API_RPS), a starting estimate assuming linear scaling. Re-test the shared database at that replica count; do not use SQL operations/s or the bootstrap smoke test as API_RPS.

With DB_LIMIT=100, RESERVED_CONNECTIONS=15, DB_POOL_MAX=10, one notification process, one finance process and one watchdog, three APIs fit the conservative shared DB connection budget (99 including reserve). Each API budgets 10 main, 6 monitoring and 1 listener. Adjust NOTIFICATION_PROCESSES, FINANCE_PROCESSES (include billing), MONITORS, DB_LIMIT and RESERVED_CONNECTIONS for actual workers, administration, backup, imports and other clients. A connection fit does not imply a throughput fit.

Before onboarding at scale, stage multiple schools and profiles, test morning login bursts, attendance writes, inbox streams/reconnects, dashboards, uploads and payment callbacks with isolated providers. Run sustained ramp and soak tests, track memory, open sockets, per-route p95/p99, queue lag, connection waits, write contention and cache age. Verify no cross-school data, dropped marks or duplicate payments. Gate rollout on API p95 below 2 seconds, perceived attendance interaction below 500 ms, acceptable error and queue budgets, and a tested failover with peak traffic. Partition placements or add capacity based on the first measured bottleneck.
