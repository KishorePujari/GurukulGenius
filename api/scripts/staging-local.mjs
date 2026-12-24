import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {Client} from 'pg';
import dotenv from 'dotenv';

// One-time local provisioning only. Never copy application records or production secrets.
assert.ok(!process.env.DEPLOY_ENV && process.env.NODE_ENV!=='production');
const url=new URL(dotenv.config({path:'.env',processEnv:{}}).parsed?.DATABASE_URL);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname) && !url.search);
const admin=new Client({connectionString:url.href});
const secret=()=>randomBytes(32).toString('hex');
const password=secret();
await admin.connect();
try{
  const result=await admin.query(`SELECT inet_server_addr() IN ('127.0.0.1'::inet,'::1'::inet) AS local,
    EXISTS(SELECT FROM pg_database WHERE datname='gg_staging') OR
    EXISTS(SELECT FROM pg_roles WHERE rolname='gg_staging_owner') AS taken`);
  assert.ok(result.rows[0].local && !result.rows[0].taken,'Requires an unused local database and role');
  url.username='gg_staging_owner';
  url.password=password;
  url.pathname='/gg_staging';
  const vars={DEPLOY_ENV:'staging',GG_DATABASE_NAME:'gg_staging',DATABASE_URL:url.href,
    NODE_ENV:'production',AUTH_DEBUG_HINTS:'false',DEMO_MODE_ENABLED:'false',NOTIF_PROVIDER_MODE:'mock',
    FIREBASE_PUSH:'false',PORT:'3100',GG_TEST_BIND:'127.0.0.1',CORS_ORIGIN:'https://localhost',
    JWT_ACCESS_SECRET:secret(),JWT_REFRESH_SECRET:secret(),ROUTING_SHARED_SECRET:secret(),
    STUDENT_PII_SECRET:secret(),HEALTH_RECORD_SECRET:secret(),GOVERNANCE_DOCUMENT_SECRET:secret()};
  writeFileSync('.env.staging.local',Object.entries(vars).map(([k,v])=>k+'='+v+'\n').join(''),{mode:0o600,flag:'wx'});
  await admin.query(`CREATE ROLE gg_staging_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${password}'`);
  await admin.query('CREATE DATABASE gg_staging OWNER gg_staging_owner TEMPLATE template0');
  await admin.query('REVOKE CONNECT ON DATABASE gg_staging FROM PUBLIC');
  await admin.query('GRANT CONNECT ON DATABASE gg_staging TO gg_staging_owner');
}finally{await admin.end();}
