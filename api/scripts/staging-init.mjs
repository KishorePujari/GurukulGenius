import {Client} from 'pg';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const {DEPLOY_ENV,GG_DATABASE_NAME,DATABASE_URL}=process.env;
assert.equal(DEPLOY_ENV,'staging');
assert.match(GG_DATABASE_NAME||'',/^[a-z][a-z0-9_]*_staging$/);
assert.ok(DATABASE_URL,'Set a dedicated staging DATABASE_URL');
const client=new Client({connectionString:DATABASE_URL,connectionTimeoutMillis:5000});
const migrate=(...args)=>execFileSync(process.execPath,['--import','tsx','scripts/migrate.ts',...args],
  {stdio:'inherit',env:{...process.env,NODE_ENV:'production'}});
await client.connect();
try{
  assert.equal((await client.query('SELECT current_database() AS name')).rows[0].name,GG_DATABASE_NAME);
  await client.query('SELECT pg_advisory_lock(987002)');
  const existing=await client.query("SELECT FROM pg_tables WHERE schemaname='public' LIMIT 1");
  if(existing.rowCount){
    const bound=await client.query("SELECT FROM deployment_identity WHERE environment='staging' AND database_name=current_database()");
    assert.equal(bound.rowCount,1,'Expected a previously bound staging database');
  }else{
    migrate('010_campus_profile_fields.sql');
    await client.query('BEGIN');
    for(const name of ['001_default_roles','002_default_permissions','003_feature_catalog','004_access_control_expansion'])
      await client.query(await readFile('sql/seeds/'+name+'.sql','utf8'));
    await client.query('COMMIT');
  }
  migrate();
}finally{await client.end();}
