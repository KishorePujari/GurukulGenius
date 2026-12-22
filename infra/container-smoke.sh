#!/usr/bin/env bash
# Hosted CI only: no live credentials, databases, public DNS or external certificate issuance.
set -euo pipefail
root=$(mktemp -d)
export GG_ROOT="$root" GG_BIND=127.0.0.1 GG_PUBLIC=gateway.test GG_REGION=STAGE_CENTRAL GG_CODE='' GG_MODE=gateway
export GG_IMAGE="gg-runtime:$GG_BUILD"
project="ggtest-$RANDOM"
compose=(docker compose -p "$project" -f infra/compose.yaml --profile '*')
cleanup() {
  "${compose[@]}" down --volumes --remove-orphans
}
trap cleanup EXIT
mkdir "$root/uploads" "$root/proxy" "$root/tls"
# A synthetic public runtime, not a production environment file.
node --input-type=module -e '
import {randomUUID} from "node:crypto";
import {writeFileSync} from "node:fs";
import {proxy} from "./infra/rollout.mjs";
const root=process.env.GG_ROOT;
const keys=["JWT_ACCESS_SECRET","JWT_REFRESH_SECRET","STUDENT_PII_SECRET","ROUTING_SHARED_SECRET"];
writeFileSync(root+"/runtime.env",keys.map(k=>k+"="+randomUUID()).join("\n")+"\nDATABASE_URL=postgresql://fixture@db/fixture\n");
writeFileSync(root+"/proxy/Caddyfile",proxy({host:"gateway.test",mode:"gateway"},"blue").replace("gateway.test {","gateway.test {\n  tls internal"));
writeFileSync(root+"/proxy/worker.caddy",proxy({host:"worker.example",mode:"worker"},"green").replace("tls /tls/fullchain.pem /tls/key.pem","tls internal"));
writeFileSync(root+"/db.yaml","services:\n  db:\n    image: postgres:16\n    environment:\n      POSTGRES_HOST_AUTH_METHOD: trust\n      POSTGRES_USER: fixture\n");
'
compose=(docker compose -p "$project" -f infra/compose.yaml -f "$root/db.yaml" --profile '*')
"${compose[@]}" config --quiet
"${compose[@]}" up -d db blue edge
"${compose[@]}" exec -T edge caddy validate --config /etc/caddy/Caddyfile
"${compose[@]}" exec -T edge caddy validate --config /etc/caddy/worker.caddy --adapter caddyfile
for attempt in {1..30}; do
  if "${compose[@]}" cp edge:/data/caddy/pki/authorities/local/root.crt "$root/root.crt" &&
    curl --noproxy "*" --silent --fail --cacert "$root/root.crt" --resolve gateway.test:443:127.0.0.1 https://gateway.test/v1/ready | grep -q "$GG_BUILD"; then
    break
  fi
  sleep 2
done
get=(curl --noproxy "*" --fail --silent --show-error --cacert "$root/root.crt" --resolve gateway.test:443:127.0.0.1)
"${get[@]}" https://gateway.test/v1/ready | grep -q "$GG_BUILD"
"${get[@]}" https://gateway.test/index.html | grep -q 'login-page'
test "$(curl --noproxy "*" --silent --cacert "$root/root.crt" --resolve gateway.test:443:127.0.0.1 -o /dev/null -w '%{http_code}' https://gateway.test/v1/auth/me/bootstrap)" = 401
