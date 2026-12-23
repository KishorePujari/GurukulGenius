import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Client} from 'pg';
import {env} from '../src/config.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const schema='compat_test_'+randomUUID().replaceAll('-','');
const admin=new Client({connectionString:env.DATABASE_URL});
await admin.connect();
await admin.query('CREATE SCHEMA '+schema);
const url=new URL(env.DATABASE_URL);
url.searchParams.set('options','-c search_path='+schema);
env.DATABASE_URL=url.href;
process.env.COMPATIBILITY_SIGNING_SECRET=randomUUID();
try{
  const {db}=await import('../src/db.js');
  try{
    assert.equal((await db.query('SELECT current_schema() AS name')).rows[0].name,schema);
    const {manage,change,runtime,restrictions}=await import('../src/services/compatibility.js');
    const school=randomUUID(),other=randomUUID();
    const actor={isCompanyRole:true,permissions:['capability.software.manage'],tenantId:school,
      accountId:randomUUID(),profileId:randomUUID()} as TenantAccessProfile;
    await db.query(`CREATE TABLE institutions(id uuid PRIMARY KEY,name text,is_active boolean);
      CREATE TABLE audit_logs(tenant_institution_id uuid,actor_account_id uuid,actor_profile_id uuid,
        event_code text,module_code text,payload_json jsonb)`);
    await db.query("INSERT INTO institutions VALUES ($1,'Test',true)",[school]);
    const migration=await readFile('sql/migrations/153_compatibility.sql','utf8');
    await db.query(migration);
    await db.query(migration);
    const rule={feature:'nativeGps',platform:'android',maker:'xiaomi',percent:0,
      institutionId:school.toUpperCase(),minOS:30,maxOS:34,minBuild:null,maxBuild:null};
    const input={version:0,reason:'Pause testing',rules:[rule]};
    for(const bad of [{percent:-1},{percent:101},{maker:'apple'},{maxOS:20},{url:'invalid'},{feature:'auth'}])
      assert.ok(!change.safeParse({...input,rules:[{...rule,...bad}]}).success);
    await assert.rejects(manage({...actor,isCompanyRole:false}));
    await assert.rejects(manage({...actor,permissions:[]},change.parse(input)));
    await assert.rejects(manage(actor,change.parse({...input,rules:[{...rule,institutionId:other}]})),/not active/);
    const first=await manage(actor,change.parse(input));
    assert.equal(first.version,1);
    await assert.rejects(manage(actor,change.parse(input)),/changed/);
    assert.deepEqual((await runtime(other,'user')).disabled,[]);
    const [disabled]= (await runtime(school,'user')).disabled;
    assert.equal(disabled.maker,'xiaomi');
    assert.ok(!('institutionId' in disabled||'percent' in disabled));
    const cohort=(percent:number)=>Array.from({length:500},(_,i)=>i).filter(i=>
      !restrictions({version:1,rules:[{...first.rules[0],percent}]},school,String(i)).length);
    const small=cohort(10),large=cohort(25);
    assert.ok(small.length>0&&small.length<large.length&&large.length<500&&small.every(i=>large.includes(i)));
    assert.equal(cohort(100).length,500);
    await manage(actor,{version:1,reason:'Reset settings',restore:0});
    assert.deepEqual((await runtime(school,'user')).disabled,[]);
    await manage(actor,{version:2,reason:'Restore settings',restore:1});
    assert.equal((await runtime(school,'user')).disabled.length,1);
    assert.equal((await db.query('SELECT * FROM audit_logs')).rowCount,3);
    const {compatibilityGate}=await import('../src/middleware/compatibility.js');
    async function gate(path:string,headers:Record<string,string>={},stop=false){
      let result=0;
      const req={path,method:headers['x-gg-rows']?'GET':'POST',body:{stop},headers,
        get:(key:string)=>headers[key.toLowerCase()]};
      const res={status(code:number){result=code;return this;},json(){}};
      await compatibilityGate(req as unknown as import('express').Request,
        res as unknown as import('express').Response,()=>{result=200;});
      return result;
    }
    assert.equal(await gate('/v1/transport/sharing'),200);
    const all=['nativeGps','rowSync','liveInbox','liveTransport','diagnostics'].map(feature=>({
      ...rule,feature,platform:'all',maker:'all',institutionId:null,minOS:null,maxOS:null
    }));
    await manage(actor,change.parse({version:3,reason:'Emergency pause',rules:all}));
    for(const path of ['/v1/transport/sharing','/v1/transport/live','/v1/sync-telemetry/device',
      '/api/notifications/inbox/events','/v1/api/notifications/inbox/events','/v1/notifications/inbox/events'])
      assert.equal(await gate(path),403);
    assert.equal(await gate('/v1/transport/position',{authorization:'Bearer trip_mock'},true),200);
    assert.equal(await gate('/v1/transport/position'),200);
    const headers={'x-gg-rows':'v1'};
    assert.equal(await gate('/v1/students',headers),200);
    assert.deepEqual(headers,{});
    await db.query("UPDATE compatibility_revisions SET policy='[]' WHERE version=4");
    await assert.rejects(manage(actor),/signature/);
    console.log('Compatibility validation, permissions, scope, cohorts, concurrency, restore and integrity passed');
  }finally{await db.end();}
}finally{
  await admin.query('DROP SCHEMA '+schema+' CASCADE');
  await admin.end();
}
