import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {Client} from 'pg';
import {env} from '../src/config.js';

const admin=new Client({connectionString:env.DATABASE_URL});
const schema='relay_test_'+randomUUID().replaceAll('-','');
await admin.connect();
await admin.query('CREATE SCHEMA '+schema);
const url=new URL(env.DATABASE_URL);
url.searchParams.set('options','-c search_path='+schema);
env.DATABASE_URL=process.env.DATABASE_LISTEN_URL=url.href;
const {db}=await import('../src/db.js');
const repo=await import('../src/repositories/transport.js');
const relay=await import('../src/services/transport-relay.js');
const release: (()=>void)[]=[];
try{
  assert.equal((await db.query('SELECT current_schema() AS name')).rows[0].name,schema);
  await db.query(`CREATE TABLE auth_accounts(id uuid,is_active boolean,is_locked boolean);
    CREATE TABLE auth_sessions(id uuid PRIMARY KEY,account_id uuid,active_profile_id uuid,access_token_hash text,
      expires_at timestamptz,refresh_expires_at timestamptz,revoked_at timestamptz);
    CREATE TABLE transport_routes(id uuid,institution_id uuid,campus_id uuid,driver uuid,attendant uuid,active boolean);
    CREATE TABLE transport_trips(id uuid,institution_id uuid,campus_id uuid,route_id uuid,ended timestamptz,position jsonb,located timestamptz);
    CREATE TABLE transport_events(institution_id uuid,campus_id uuid,trip_id uuid,student_id uuid,mark text)`);
  const sql=await readFile('sql/migrations/152_transport_sharing.sql','utf8');
  await db.query(sql);await db.query(sql);
  const [institutionId,campusId,profileId,route,trip,session,account,child,next]=Array.from({length:9},()=>randomUUID());
  const scope={institutionId,campusId,profileId,route,trip};
  await db.query('INSERT INTO auth_accounts VALUES($1,true,false)',[account]);
  for(const id of [session,next])await db.query(`INSERT INTO auth_sessions VALUES($1,$2,$3,$4,
    now()+interval '15 minutes',now()+interval '1 day',null)`,[id,account,profileId,id]);
  await db.query('INSERT INTO transport_routes VALUES($1,$2,$3,$4,null,true)',[route,institutionId,campusId,profileId]);
  await db.query('INSERT INTO transport_trips VALUES($1,$2,$3,$4)',[trip,institutionId,campusId,route]);
  assert.equal(await repo.issue(db,scope,session,'grant'),1);
  assert.equal(await repo.sharingSession({...scope,trip:randomUUID()},'grant'),undefined);
  assert.equal(await repo.sharingSession({...scope,campusId:randomUUID()},'grant'),undefined);
  await repo.rotateSharing(db,institutionId,session,next);
  assert.equal((await repo.sharingSession(scope,'grant')).id,next);
  await db.query('UPDATE auth_sessions SET revoked_at=now() WHERE id=$1',[next]);
  assert.equal(await repo.sharingSession(scope,'grant'),undefined);
  await repo.issue(db,scope,session,'new');
  const key=[institutionId,campusId,trip].join(':');
  const family:object[]=[],staff:object[]=[],other:object[]=[];
  release.push(relay.subscribe({keys:[key],child},event=>family.push(event)),
    relay.subscribe({keys:[key],child:undefined},event=>staff.push(event)),
    relay.subscribe({keys:[randomUUID()+':'+campusId+':'+trip],child},event=>other.push(event)));
  await repo.locate(db,scope,route,trip,profileId,{lat:12,lng:77,accuracy:10});
  for(let i=0;i<30&&!family.length;i++){await repo.signal(db,scope,trip,true);await wait(100);}
  assert.ok(family.length && staff.length);
  assert.deepEqual(other,[]);
  await db.query("INSERT INTO transport_events VALUES($1,$2,$3,$4,'Alighted')",[institutionId,campusId,trip,child]);
  await repo.signal(db,scope,trip,true);
  await wait(250);
  assert.deepEqual(family.at(-1),{refresh:true});
  assert.ok('position' in staff.at(-1)!);
  await repo.revokeSharing(db,scope,'new');
  assert.equal(await repo.sharingSession(scope,'new'),undefined);
  await repo.issue(db,scope,session,'new');
  await db.query('UPDATE transport_trips SET ended=now()');
  assert.equal(await repo.sharingSession(scope,'new'),undefined);
  console.log('Scoped grants, rotation, logout, PostgreSQL fan-out, rider exclusion and trip closure passed');
}finally{
  for(const stop of release)stop();
  await db.end();
  await admin.query('DROP SCHEMA '+schema+' CASCADE');
  await admin.end();
}
