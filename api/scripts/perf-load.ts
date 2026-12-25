import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Client,Pool} from 'pg';
import {z} from 'zod';
import assert from 'node:assert/strict';
import {env} from '../src/config.js';
import {poolSettings} from '../src/db.js';
import {sessionSql,inboxSql} from '../src/repositories/frequent-reads.js';

const bounded=(max:number,def:number)=>z.coerce.number().int().positive().max(max).default(def);
const {ROWS,REQUESTS,CONCURRENCY}=z.object({
  ROWS:bounded(500000,100000),REQUESTS:bounded(10000,300),CONCURRENCY:bounded(50,10)
}).parse(process.env);
const url=new URL(env.DATABASE_URL);
if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.search||env.NODE_ENV==='production')
  throw Error('Use a local development PostgreSQL URL without query options');
const schema='perf_'+randomUUID().replaceAll('-','');
const admin=new Client({connectionString:url.href});
url.searchParams.set('options','-c search_path='+schema);
const pool=new Pool({connectionString:url.href,max:poolSettings.DB_POOL_MAX,
  connectionTimeoutMillis:poolSettings.DB_POOL_CONNECT_MS,statement_timeout:30000});
const school=randomUUID(),profile=randomUUID();
async function exercise(label:string){
  await Promise.all(Array.from({length:CONCURRENCY},async()=>{
    await pool.query(sessionSql,['1']);
    await pool.query(inboxSql,[profile,school,[]]);
  }));
  let cursor=0,peakWaiting=0;
  const elapsed:number[]=[];
  const started=performance.now();
  const workers=Array.from({length:CONCURRENCY},async()=>{
    while(cursor<REQUESTS){
      const i=cursor++;
      const start=performance.now();
      const lease=pool.connect();
      peakWaiting=Math.max(peakWaiting,pool.waitingCount);
      const client=await lease;
      try{
        const token=String(1+(i*7919)%ROWS);
        assert.equal((await client.query(sessionSql,[token])).rowCount,1);
        const result=await client.query(inboxSql,[profile,school,[]]);
        assert.equal(result.rows[0].total_threads,Math.min(1000,ROWS));
      }finally{client.release();}
      elapsed.push(performance.now()-start);
    }
  });
  await Promise.all(workers);
  const duration=performance.now()-started;
  elapsed.sort((a,b)=>a-b);
  const percentile=(p:number)=>Number(elapsed[Math.ceil(p*elapsed.length)-1].toFixed(2));
  console.log(JSON.stringify({label,rows:ROWS,requests:REQUESTS,concurrency:CONCURRENCY,pool:poolSettings.DB_POOL_MAX,
    peakWaiting,operationsPerSecond:Math.round(1000*REQUESTS/duration),p50ms:percentile(.5),p95ms:percentile(.95),p99ms:percentile(.99)}));
}
await admin.connect();
try {
  await admin.query('CREATE SCHEMA '+schema);
  try {
    assert.equal((await pool.query('SELECT current_schema() name')).rows[0].name,schema);
    await pool.query(`CREATE TABLE auth_accounts(id int PRIMARY KEY,is_active boolean,is_locked boolean);
      INSERT INTO auth_accounts VALUES(1,true,false);
      CREATE TABLE auth_sessions AS SELECT i id,1 account_id,1 active_profile_id,i::text access_token_hash,
        now() created_at,now()+interval '1 day' expires_at,NULL::timestamptz revoked_at FROM generate_series(1,${ROWS}) i;
      CREATE TABLE communication_inbox AS SELECT '${school}'::uuid institution_id,
        CASE WHEN i<=1000 THEN '${profile}'::uuid ELSE gen_random_uuid() END profile_id,
        i thread_id,false is_archived,false is_muted,true is_unread,1 unread_count,i last_message_id,now() updated_at
        FROM generate_series(1,${ROWS}) i;
      CREATE INDEX ON communication_inbox(profile_id,is_archived,is_unread,updated_at DESC);
      CREATE TABLE communication_threads AS SELECT thread_id id,institution_id,NULL::uuid campus_id FROM communication_inbox;
      CREATE UNIQUE INDEX ON communication_threads(id);
      CREATE TABLE communication_thread_participants AS SELECT thread_id,profile_id,true is_active FROM communication_inbox;
      CREATE UNIQUE INDEX ON communication_thread_participants(thread_id,profile_id);
      CREATE TABLE ops_samples(id int);
      CREATE TABLE staff_contacts(mobile_primary text);
      CREATE TABLE attendance_sessions(institution_id uuid,attendance_date date,campus_id uuid,is_active boolean);
      CREATE TABLE auth_profiles(institution_id uuid,account_id uuid,is_default boolean,updated_at timestamptz,is_active boolean);
      ANALYZE auth_accounts; ANALYZE auth_sessions; ANALYZE communication_inbox;`);
    await exercise('before indexes');
    await pool.query(await readFile('sql/migrations/149_performance.sql','utf8'));
    await exercise('after indexes');
  } finally {
    await pool.end();
    await admin.query('DROP SCHEMA '+schema+' CASCADE');
  }
} finally {await admin.end();}
