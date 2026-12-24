import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {Client} from 'pg';
import {env} from '../src/config.js';

const schema='monitor_test_'+randomUUID().replaceAll('-','');
const connection=new URL(env.DATABASE_URL);
const admin=new Client({connectionString:env.DATABASE_URL});
await admin.connect();
await admin.query('CREATE SCHEMA '+schema);
connection.searchParams.set('options','-c search_path='+schema);
process.env.MONITOR_DATABASE_URL=connection.href;
process.env.MONITOR_REGION='TEST';
env.DATABASE_URL=connection.href;
const store=await import('../src/repositories/monitoring.js');
try {
  assert.equal((await store.ops.query('SELECT current_schema() AS name')).rows[0].name,schema);
  const {queueSnapshot}=await import('../src/repositories/mobile-changes.js');
  const school=randomUUID();
  await store.ops.query(`CREATE TABLE mobile_change_events(institution_id uuid,created_at timestamptz);
    CREATE TABLE mobile_change_delivery(institution_id uuid,attempts int,expires timestamptz)`);
  await store.ops.query(`INSERT INTO mobile_change_events VALUES
    ($1,now()),($1,now()-interval '2 days'),(gen_random_uuid(),now())`,[school]);
  await store.ops.query(`INSERT INTO mobile_change_delivery VALUES
    ($1,0,now()+interval '1 hour'),($1,1,now()+interval '1 hour'),($1,4,now()+interval '1 hour'),($1,5,now()+interval '1 hour'),
    ($1,5,now()-interval '1 hour'),(gen_random_uuid(),0,now()+interval '1 hour')`,[school]);
  assert.deepEqual(await queueSnapshot(school,store.ops),
    {events:1,waiting:1,retrying:2,final:1,truncated:false});
  await store.ops.query(`CREATE TABLE notifications(status text,next_retry_at timestamptz,scheduled_at timestamptz);
    CREATE TABLE notification_delivery_queue(status text,next_attempt_at timestamptz);
    INSERT INTO notifications VALUES('PENDING',NULL,NULL),('QUEUED',NULL,now()+interval '1 hour');
    INSERT INTO notification_delivery_queue VALUES('PENDING',now());`);
  const migration=await readFile('sql/migrations/148_monitoring.sql','utf8');
  await store.ops.query(migration);
  await store.ops.query(migration);
  await store.ops.query('ALTER TABLE ops_samples ADD COLUMN pool_stats jsonb');
  await store.ops.query(await readFile('sql/migrations/151_device_intelligence.sql','utf8'));
  await store.ops.query(await readFile('sql/migrations/155_rollout_samples.sql','utf8'));
  await store.ops.query(await readFile('sql/migrations/157_rollout_outcomes.sql','utf8'));
  await store.ops.query(await readFile('sql/migrations/159_rollout_recovery.sql','utf8'));
  const repo=await import('../src/repositories/device-intelligence.js');
  const devices=await import('../src/services/device-intelligence.js');
  const report=devices.reportSchema.parse({institutionId:randomUUID(),profileId:randomUUID(),
    platform:'android',maker:'xiaomi',os:34,build:12,issues:['sync_failed']});
  assert.equal(devices.reportSchema.safeParse({...report,location:'private'}).success,false);
  assert.equal(devices.reportSchema.safeParse({...report,issues:['sync_failed','sync_failed']}).success,false);
  const access={tenantId:randomUUID(),profileId:report.profileId} as Parameters<typeof devices.submitDevice>[0];
  assert.equal(await devices.submitDevice(access,report),false);
  assert.equal(await devices.submitDevice({...access,tenantId:report.institutionId,profileId:randomUUID()},report),false);
  for(const key of ['a','a','b','c'])await repo.record(report,null,key);
  const overview=await repo.cohorts();
  assert.equal(overview.reporting,3);
  assert.equal(overview.groups[0].affected,3);
  assert.deepEqual(await devices.deviceWarnings(),['Mobile: sync failed']);
  await repo.record({...report,issues:[]},null,'a');
  assert.deepEqual(await devices.deviceWarnings(),[]);
  await store.ops.query("UPDATE ops_devices SET seen=now()-interval '8 days'");
  assert.equal(await store.backlog(),2);
  await store.heartbeat('payments',false,123);
  await store.heartbeat('payments',true,10);
  await store.sample([1,0,0,0,0,0,0,0],{'auth 503':1});
  await Promise.all([1,2].map(()=>store.reconcile(5,2,['Example'])));
  const data=await store.snapshot(null);
  assert.equal(data.jobs[0].healthy,true);
  assert.equal(Number(data.jobs[0].failures),1);
  assert.equal(data.samples[0].errors['auth 503'],1);
  assert.equal(data.incidents.length,1);
  const alerts=(await Promise.all([store.claim(),store.claim()])).flat();
  assert.equal(alerts.length,1);
  assert.equal(alerts[0].phase,'opened');
  await store.reconcile(2,0,[]);
  assert.equal((await store.claim()).length,0);
  await store.ops.query('UPDATE ops_alerts SET due=now()');
  assert.equal((await store.claim())[0].id,alerts[0].id);
  await store.delivered(alerts[0].id);
  const recovery=await store.claim();
  assert.equal(recovery[0].phase,'resolved');
  await store.delivered(recovery[0].id);
  await store.cleanup();
  assert.equal((await store.ops.query('SELECT * FROM ops_devices')).rowCount,0);
  console.log('Monitoring migration, queue depth, incident lifecycle, concurrent claims and retry passed');
} finally {
  await store.ops.end();
  await admin.query('DROP SCHEMA '+schema+' CASCADE');
  await admin.end();
}
