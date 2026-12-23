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
process.env.MONITOR_DATABASE_URL=url.href;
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
    for(const file of ['151_device_intelligence','154_rollout_guard','155_rollout_samples','156_staged_rollouts','157_rollout_outcomes','158_rollout_risk','159_rollout_recovery','160_mobile_releases']){
      const sql=await readFile('sql/migrations/'+file+'.sql','utf8');
      await db.query(sql);
      await db.query(sql);
    }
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
    const {ops}=await import('../src/repositories/monitoring.js');
    try{
      assert.equal((await ops.query('SELECT current_schema() AS name')).rows[0].name,schema);
      const {exposed,watchRollout}=await import('../src/services/rollout.js');
      const {rolloutStatus}=await import('../src/repositories/rollout.js');
      const {record}=await import('../src/repositories/device-intelligence.js');
      const {reportSchema}=await import('../src/services/device-intelligence.js');
      await manage(actor,change.parse({...input,version:4}));
      const reports=Array.from({length:22},(_,i)=>reportSchema.parse({institutionId:school,profileId:randomUUID(),
        revision:5,platform:'android',maker:'xiaomi',os:34,build:1,issues:i===0?['runtime_error']:[]}));
      for(const r of reports)await record(r,null,r.profileId);
      await manage(actor,change.parse({...input,version:5,rules:[{...rule,percent:100}]}));
      const send=async(i:number,failed:boolean)=>{
        const r=reportSchema.parse({...reports[i],revision:6,build:i===21?2:1,issues:failed?['runtime_error']:[]});
        assert.ok(await exposed(r));
        await record(r,null,r.profileId,true);
      };
      assert.ok(!await exposed({...reports[0],revision:6,institutionId:other}));
      assert.ok(!await exposed({...reports[0],revision:6,maker:'samsung'}));
      assert.ok(!await exposed(reports[0]));
      for(let i=0;i<19;i++)await send(i,i<=5);
      await send(21,true);
      await send(5,true);
      assert.deepEqual(await watchRollout(),[]);
      const sparse=await rolloutStatus();
      assert.equal(sparse.samples,19);
      assert.equal(sparse.failures,5);
      assert.equal(sparse.state,'collecting');
      await send(19,false);
      assert.match((await watchRollout())[0],/threshold/);
      await send(5,false);
      assert.deepEqual(await watchRollout(),[]);
      assert.equal((await rolloutStatus()).state,'healthy');
      await send(5,true);
      await watchRollout();
      await db.query("UPDATE compatibility_checks SET breached_at=now()-interval '4 minutes',checked_at=now()-interval '3 minutes'");
      await watchRollout();
      assert.equal((await rolloutStatus()).state,'warning');
      await db.query("UPDATE compatibility_checks SET breached_at=now()-interval '3 minutes'");
      await Promise.all([watchRollout(),watchRollout()]);
      const result=await rolloutStatus();
      assert.equal(result.state,'rolled_back');
      assert.equal(result.current,7);
      assert.equal((await manage(actor)).rules[0].percent,0);
      assert.equal((await db.query("SELECT * FROM audit_logs WHERE event_code='COMPATIBILITY_AUTO_ROLLBACK'")).rowCount,1);
      await watchRollout();
      assert.equal((await manage(actor)).version,7);
      const global={...rule,institutionId:null};
      await manage(actor,change.parse({...input,version:7,rules:[global]}));
      const across=reports.map((r,i)=>({...r,institutionId:i===21?other:school,revision:8,issues:[]}));
      for(const r of across)await record(r,null,r.profileId);
      await manage(actor,change.parse({...input,version:8,rules:[{...global,percent:100}]}));
      for(const r of across){
        const sample=reportSchema.parse({...r,revision:9,issues:['sync_failed']});
        assert.ok(await exposed(sample));
        await record(sample,null,r.profileId,!!await exposed(sample));
        if(r===across[20]){
          assert.deepEqual(await watchRollout(),[]);
          assert.equal((await rolloutStatus()).failures,21);
        }
      }
      const alerts=await watchRollout();
      assert.equal((await rolloutStatus()).failures,22);
      assert.match(alerts[0],/threshold/);
      await db.query("UPDATE ops_devices SET seen=now()-interval '2 hours'");
      assert.deepEqual(await watchRollout(),[]);
      assert.equal((await rolloutStatus()).samples,0);
      await manage(actor,{version:9,reason:'Manual rollback',restore:8});
      await manage(actor,{version:10,reason:'Manual restore',restore:9});
      assert.deepEqual(await watchRollout(),[]);
      assert.equal((await rolloutStatus()).state,null);
      await manage(actor,change.parse({...input,version:11}));
      const start=(percent:number)=>change.parse({...input,automatic:true,version:12,rules:[{...rule,percent}]});
      await assert.rejects(manage(actor,start(50)),/next stage/);
      await assert.rejects(manage({...actor,isCompanyRole:false},start(10)));
      const initial=await manage(actor,start(10));
      assert.equal(initial.automatic,true);
      const rows=Array.from({length:1500},(_,i)=>String(i)).filter(id=>!restrictions(initial,school,id).length).slice(0,22);
      assert.equal(rows.length,22);
      assert.equal((await runtime(school,rows[0])).monitored?.feature,'nativeGps');
      assert.equal((await runtime(other,rows[0])).monitored,undefined);
      for(const id of rows)assert.equal(await exposed({...reports[0],profileId:id,revision:13}),'nativeGps');
      const seed=async(version:number)=>{
        await db.query(`INSERT INTO ops_devices(institution_id,reporter,region,platform,maker,os,build,issues,
            baseline,baseline_seen,revision,exposed,succeeded,outcome_seen)
          SELECT $1,'stage'||$2::int||i,'test','android','xiaomi',34,1,'{}','{}',now()-interval '1 minute',
            $2,true,i<>1,now() FROM generate_series(1,20) i`,[school,version]);
      };
      const fastForward=async(version:number)=>db.query("UPDATE compatibility_checks SET stable_since=now()-interval '31 minutes' WHERE version=$1",[version]);
      await seed(13);
      await watchRollout();
      assert.match((await rolloutStatus()).progression.hold,/Success/);
      const {evaluate,admitted}=await import('../src/services/rollout-recovery.js');
      await db.query("UPDATE ops_devices SET succeeded=false WHERE revision=13");
      await watchRollout();
      const group=async()=> (await rolloutStatus()).exclusions[0];
      const cooldown=await group();
      assert.equal(cooldown.recovery.percent,0);
      const hoursAgo=async(field:string,minutes:number)=>db.query(`UPDATE compatibility_checks
        SET exclusions=jsonb_set(exclusions,$1::text[],to_jsonb($2::bigint)) WHERE version=13`,
        [['0','recovery',field],Date.now()-minutes*60000]);
      await hoursAgo('started',61);
      await watchRollout();
      assert.equal((await group()).recovery.percent,0);
      await db.query('UPDATE ops_devices SET recovery_id=$1,succeeded=null WHERE revision=13',[cooldown.recovery.id]);
      await Promise.all([watchRollout(),watchRollout()]);
      const trial=await group();
      assert.equal(trial.recovery.percent,10);
      const ids=Array.from({length:1000},(_,i)=>String(i));
      const active=ids.filter(id=>admitted(trial.recovery,13,school,id));
      assert.ok(active.length>0&&active.length<ids.length);
      const now=Date.now();
      const failure={id:trial.recovery.id,reports:10,schools:2,successfulSchools:1,successes:8,failed:true,fresh:true,freshSuccess:true};
      const retry=evaluate(trial,[failure],now,true,false,false)!;
      assert.equal(retry.recovery?.percent,0);
      const second=evaluate({...trial,recovery:{...trial.recovery,failures:1}},[failure],now,true,false,false)!;
      assert.equal(second.recovery?.status,'Manual review');
      assert.equal(evaluate(trial,[{...failure,failed:false}],now,true,true,false)?.recovery?.stable,null);
      assert.equal(evaluate(trial,[],now+7200001,true,false,false)?.recovery?.percent,0);
      for(const percent of [10,25,50,100]){
        const r=(await group()).recovery;
        assert.equal(r.percent,percent);
        assert.ok(active.every(id=>admitted(r,13,school,id)));
        await watchRollout();
        assert.equal((await group()).recovery.stable,null);
        await db.query('UPDATE ops_devices SET recovery_id=$1,succeeded=true,outcome_seen=now() WHERE revision=13',[r.id]);
        await watchRollout();
        assert.ok((await group()).recovery.stable);
        await hoursAgo('started',35);
        await hoursAgo('stable',31);
        await Promise.all([watchRollout(),watchRollout()]);
      }
      assert.equal(await group(),undefined);
      assert.equal((await db.query("SELECT * FROM audit_logs WHERE event_code='COMPATIBILITY_RECOVERY'")).rowCount,5);
      console.log('Recovery cooldown, stale rounds, nested admission, retries, timeout, scope, restoration and audit passed');
      await db.query("UPDATE ops_devices SET succeeded=true,issues='{runtime_error}' WHERE revision=13");
      await watchRollout();
      assert.equal((await rolloutStatus()).state,'warning');
      await db.query("UPDATE ops_devices SET issues='{}',outcome_seen=now()-interval '15 minutes' WHERE revision=13");
      await watchRollout();
      assert.equal((await rolloutStatus()).progression.attempts,0);
      await db.query("UPDATE compatibility_revisions SET published_at=now()-interval '20 minutes' WHERE version=13");
      await db.query("UPDATE ops_devices SET baseline_seen=now()-interval '21 minutes' WHERE revision=13");
      await watchRollout();
      assert.match((await rolloutStatus()).progression.hold,/fresh/);
      await db.query("UPDATE ops_devices SET outcome_seen=now() WHERE revision=13");
      await watchRollout();
      assert.ok((await rolloutStatus()).stable_since);
      await fastForward(13);
      await db.query("UPDATE compatibility_checks SET checked_at=now()-interval '100 seconds' WHERE version=13");
      await watchRollout();
      assert.equal((await manage(actor)).version,13);
      await fastForward(13);
      await Promise.all([watchRollout(),watchRollout()]);
      const promoted=await manage(actor);
      assert.equal(promoted.version,14);
      assert.equal(promoted.rules[0].percent,25);
      assert.equal((await db.query("SELECT * FROM audit_logs WHERE event_code='COMPATIBILITY_ADVANCED'")).rowCount,1);
      await watchRollout();
      assert.equal((await rolloutStatus()).samples,0);
      await assert.rejects(manage(actor,{version:13,stop:true,reason:'Old revision'}),/changed/);
      assert.equal((await rolloutStatus()).risk.projection,null);
      await seed(14);
      await db.query('UPDATE ops_devices SET succeeded=true WHERE revision=14');
      await watchRollout();
      await fastForward(14);
      await manage(actor,{version:14,stop:true,reason:'Operator stops plan'});
      await watchRollout();
      assert.equal((await rolloutStatus()).stopped,true);
      assert.equal((await manage(actor)).version,14);
      await db.query(`INSERT INTO ops_devices(institution_id,reporter,region,platform,maker,os,build,issues,
          baseline,baseline_seen,revision,exposed,succeeded,outcome_seen)
        SELECT $1,'large'||i,'test','android','xiaomi',34,2,'{}','{}',now()-interval '1 minute',
          14,true,true,now() FROM generate_series(1,280) i`,[school]);
      await db.query("UPDATE ops_devices SET succeeded=false WHERE revision=14 AND reporter IN ('stage141','stage142','stage143','stage144','stage145')");
      await Promise.all([watchRollout(),watchRollout()]);
      const guarded=await rolloutStatus();
      assert.equal(guarded.risk.projection.expected,1.7);
      assert.equal(guarded.risk.level,'High');
      assert.equal(guarded.exclusions.length,1);
      assert.equal(guarded.exclusions[0].build,1);
      assert.equal((await db.query("SELECT * FROM audit_logs WHERE event_code='COMPATIBILITY_COHORT_EXCLUDED' AND payload_json->>'version'='14'")).rowCount,1);
      const newcomer=Array.from({length:1500},(_,i)=>String(i)).find(id=>
        restrictions(initial,school,id).length&&!restrictions(promoted,school,id).length)!;
      const clock=Date.now;
      try{
        Date.now=()=>clock()+16000;
        const blocked=await runtime(school,newcomer);
        assert.deepEqual(blocked.disabled,[{feature:'nativeGps',platform:'android',maker:'xiaomi',
          minOS:34,maxOS:34,minBuild:1,maxBuild:1}]);
        assert.deepEqual((await runtime(other,newcomer)).disabled,[]);
        assert.deepEqual((await runtime(school,rows[0])).disabled,[]);
      }finally{Date.now=clock;}
      const {assess}=await import('../src/services/rollout-risk.js');
      const singleSchool=assess({...guarded.progression,cohorts:guarded.exclusions},true);
      assert.equal(singleSchool.incompatible.length,0);
      assert.equal(assess({...guarded.progression,cohorts:[{...guarded.exclusions[0],schools:2}]},true).incompatible.length,1);
      await db.query('UPDATE ops_devices SET succeeded=true WHERE revision=14');
      await watchRollout();
      assert.equal((await rolloutStatus()).exclusions.length,1);
      assert.equal((await rolloutStatus()).stable_since,null);
      await db.query("UPDATE ops_devices SET issues='{runtime_error}' WHERE revision=14");
      await watchRollout();
      await db.query("UPDATE compatibility_checks SET breached_at=now()-interval '3 minutes' WHERE version=14");
      await watchRollout();
      assert.equal((await manage(actor)).rules[0].percent,10);
      assert.equal((await manage(actor)).automatic,false);
      assert.deepEqual((await manage(actor)).exclusions,[]);
      console.log('Risk forecast, masked cohort, exclusion scope, persistence, audit and rollback passed');
      console.log('Staged opt-in, eligibility, freshness, stability, promotion race, stop and rollback passed');
      console.log('Rollout scope, matched baseline, duplicate, sparse sample, recovery, gap, sustained breach and single reversal passed');
    }finally{await ops.end();}
    await db.query("UPDATE compatibility_revisions SET policy='[]' WHERE version=15");
    await assert.rejects(manage(actor),/signature/);
    const {manageReleases,checkRelease,release}=await import('../src/services/mobile-releases.js');
    const device={platform:'android' as const,appId:'com.example.school',build:5};
    const policy=release.parse({version:0,platform:device.platform,appId:device.appId,institutionId:null,
      minimum:4,latest:10,percent:0,enabled:true,available:true,storeId:null,reason:'Pilot release'});
    assert.equal(await checkRelease(device,school,'p'),undefined);
    await assert.rejects(manageReleases({...actor,isCompanyRole:false},policy));
    await assert.rejects(manageReleases({...actor,permissions:[]}));
    await assert.rejects(manageReleases(actor,{...policy,institutionId:other}));
    for(const bad of [{minimum:11},{available:false},{percent:101},{appId:'https://invalid'},{platform:'ios'}])
      assert.ok(!release.safeParse({...policy,...bad}).success);
    await manageReleases(actor,policy);
    await assert.rejects(manageReleases(actor,policy),/changed/);
    assert.equal(await checkRelease(device,school,'p'),undefined);
    assert.ok((await checkRelease({...device,build:3},school,'p'))?.required);
    const scoped=await manageReleases(actor,{...policy,institutionId:school,minimum:6,percent:100});
    assert.ok((await checkRelease(device,school,'p'))?.required);
    assert.equal((await checkRelease({...device,build:6},school,'p'))?.required,false);
    assert.equal(await checkRelease({...device,build:10},school,'p'),undefined);
    assert.equal(await checkRelease(device,other,'p'),undefined);
    assert.equal(await checkRelease({...device,appId:'com.example.other'},school,'p'),undefined);
    const local={...policy,institutionId:school,version:scoped.history[0].version,minimum:1,percent:25};
    const partial=await manageReleases(actor,local);
    assert.equal((await checkRelease({...device,build:2},school,'p'))?.minimum,4);
    const offers=await Promise.all(Array.from({length:40},(_,i)=>checkRelease(device,school,String(i))));
    assert.ok(offers.some(Boolean)&&offers.some(o=>!o));
    assert.deepEqual(offers[0],await checkRelease(device,school,'0'));
    await manageReleases(actor,{...local,version:partial.history[0].version,enabled:false});
    assert.equal(await checkRelease(device,school,'p'),undefined);
    await manageReleases(actor,{...policy,platform:'ios',storeId:'123456789',percent:100});
    assert.equal((await checkRelease({...device,platform:'ios'},school,'p'))?.url,'https://apps.apple.com/app/id123456789');
    assert.equal((await db.query("SELECT * FROM audit_logs WHERE event_code='MOBILE_RELEASE_PUBLISHED'")).rowCount,5);
    console.log('Mobile release permissions, store targeting, cohorts, mandatory floor, disabling and isolation passed');
    console.log('Compatibility validation, permissions, scope, cohorts, concurrency, restore and integrity passed');
  }finally{await db.end();}
}finally{
  await admin.query('DROP SCHEMA '+schema+' CASCADE');
  await admin.end();
}
