# Central gateway rollout

Phase 3A/3B routes JSON API traffic between instances of the same release.
Use one shared PostgreSQL database, identical application secrets and shared
upload storage. This is not independent regional data storage or a data migration.

1. Review all pending migrations, including permission changes in 081 and 082.
   From api/ run `./node_modules/.bin/tsx scripts/migrate.ts` after approval.
   Migration 083 creates the registry and LOCAL destination.
2. Set `ROUTING_MODE=gateway` on the central API, restart it and point all
   clients at that public origin. With no remote destinations, all schools
   run locally. The default `local` mode bypasses routing and disables
   registry management; never use it as a fallback after assigning schools.
3. For remote workers set `ROUTING_SHARED_SECRET` to the same high-entropy
   secret (at least 32 characters) on gateway and workers via secret storage.
   Restrict worker ingress to the gateway. Use private HTTPS origins with
   trusted certificates, without trailing slashes, path, credentials or query.
   Example gateway environment:

   ```dotenv
   ROUTING_MODE=gateway
   ROUTING_TARGETS={"SOUTH":"https://south.internal.example","WEST":"https://west.internal.example"}
   ```

   Start each worker with `ROUTING_MODE=worker` and its corresponding
   `ROUTING_WORKER_CODE` (e.g. SOUTH). Plain HTTP is allowed only for
   loopback development outside production. Do not log query strings,
   authorization headers, request bodies or internal gateway headers.
4. As a company operator with `capability.software.manage`, open Platform
   Settings > Server Routing. Register an approved code and region. Test a
   non-production school first, then review and confirm each assignment.
   Check the routing audit events and verify login, profile switch, inbox
   and a tenant write. To roll back, assign the school back to LOCAL before
   disabling/removing a worker. In-flight work is not drained automatically.

Login, profile selection, security, feature settings, routing administration,
notification callbacks and uploads stay central. A worker verifies the profile
and destination again. Remote errors are not retried; check the result of a
timed-out write before resubmitting. Health and readiness are per process,
not end-to-end worker probes. Background jobs are outside this HTTP gateway.
