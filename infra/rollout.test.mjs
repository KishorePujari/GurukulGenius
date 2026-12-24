import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {roll,proxy,validate} from './rollout.mjs';
import {hostIssues,policyIssues,validBackup,liveIssues} from './site-check.mjs';
import {mkdtemp,writeFile,mkdir,copyFile,chmod,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const example=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url),'utf8'));
const config=site=>['DEPLOY_ENV='+site.environment,'DATABASE_URL=postgresql://db/fixture',
  'MONITOR_WORKERS='+site.jobs.join(','),...['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','STUDENT_PII_SECRET','ROUTING_SHARED_SECRET']
    .map(key=>key+'='+randomUUID())].join('\n');

const gateway={...example('production'),host:'portal.school.edu',publicHost:'portal.school.edu'};
const settings=()=>config(gateway).replace('postgresql://db/fixture','postgresql://db/fixture?sslmode=verify-full')+
  '\nHEALTH_RECORD_SECRET='+randomUUID()+'\nGOVERNANCE_DOCUMENT_SECRET='+randomUUID()+
  '\nMONITOR_ALERT_URL=https://alerts.school.edu/hook\nFIREBASE_PUSH=true\nGG_DATABASE_NAME=fixture\nGOOGLE_CLOUD_PROJECT=school-prod';
test('staging forbids production databases, Firebase projects and live providers',()=>{
  const site={...gateway,environment:'staging'};
  const values=validate(site,'staging',settings().replace('DEPLOY_ENV=production','DEPLOY_ENV=staging')
    .replaceAll('fixture','gg_staging').replace('school-prod','school-staging')+'\nNOTIF_PROVIDER_MODE=mock');
  assert.deepEqual(policyIssues(site,values),[]);
  for(const [key,value] of Object.entries({GG_DATABASE_NAME:'gg',GOOGLE_CLOUD_PROJECT:'school-prod',
    NOTIF_PROVIDER_MODE:'live',RAZORPAY_KEY_ID:'rzp_live_blocked',BILLING_ALLOW_LIVE:'true'}))
    assert.ok(policyIssues(site,new Map(values).set(key,value)).length,key);
});
const proof=()=>({time:new Date().toISOString(),event:'healthy',region:gateway.region,environment:'production',
  replicated:true,verified:Date.now(),drilled:Date.now()});

test('pilot deployment blocks insecure provider, database, secrets and routing settings',()=>{
  const values=validate(gateway,'production',settings());
  assert.deepEqual(policyIssues(gateway,values),[]);
  for(const [key,value] of Object.entries({
    DATABASE_URL:'postgres://db/name?sslmode=disable',AUTH_DEBUG_HINTS:'true',DEMO_MODE_ENABLED:'true',
    NODE_TLS_REJECT_UNAUTHORIZED:'0',MONITOR_ALERT_URL:'http://alerts.school.edu',FIREBASE_PUSH:'false',
    HEALTH_RECORD_SECRET:values.get('JWT_ACCESS_SECRET'),ROUTING_TARGETS:'{"SOUTH":"https://host.example"}'
  }))assert.ok(policyIssues(gateway,new Map(values).set(key,value)).length,key);
  assert.ok(policyIssues(example('production'),values).length);
  assert.deepEqual(policyIssues(gateway,new Map(values).set('FIREBASE_PUSH','false').set('NOTIF_PROVIDER_MODE','live')
    .set('PUSH_PROVIDER_URL','https://push.school.edu').set('PUSH_PROVIDER_API_KEY',randomUUID())),[]);
});

test('backup evidence must be current and match placement, environment and replication policy',()=>{
  const p=proof();
  assert.ok(validBackup(p,gateway));
  for(const change of [{region:'OTHER'},{environment:'staging'},{replicated:false},{time:'bad'},
    {drilled:0},{verified:Date.now()+60000},{time:new Date(Date.now()-3600001).toISOString()}])
    assert.ok(!validBackup({...p,...change},gateway));
});

test('host review checks installed hooks and storage, does not disclose malformed secrets',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'gg-review-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  assert.equal((await hostIssues(dir,gateway)).length,4);
  await mkdir(join(dir,'uploads'));
  await mkdir(join(dir,'hooks'));
  await writeFile(join(dir,'uploads/.gg-storage'),'production');
  await writeFile(join(dir,'backup-health.json'),JSON.stringify(proof()));
  for(const name of ['preflight','verify-jobs']){
    const file=join(dir,'hooks',name);
    await copyFile(new URL('hooks/'+name,import.meta.url),file);
    await chmod(file,0o750);
  }
  assert.deepEqual(await hostIssues(dir,gateway),[]);
  await writeFile(join(dir,'site.json'),JSON.stringify(gateway));
  const secret=randomUUID();
  await writeFile(join(dir,'runtime.env'),settings()+'\nROUTING_TARGETS='+secret,{mode:0o600});
  const run=spawnSync(process.execPath,[fileURLToPath(new URL('rollout.mjs',import.meta.url)),'review','production'],
    {env:{GG_ROOT:dir},encoding:'utf8'});
  assert.equal(run.status,1);
  assert.match(run.stderr,/BLOCKED/);
  assert.ok(!(run.stdout+run.stderr).includes(secret));
});

test('live pilot checks require the expected release, secure headers and role-specific denial',async()=>{
  const build='a'.repeat(40)+'-2-1';
  const headers={'strict-transport-security':'max-age=31536000','cache-control':'no-store','x-content-type-options':'nosniff'};
  const responder=(status,fields={},h=headers)=>async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    return url.endsWith('/ready')?Response.json({ok:true,db:'up',build,release:build.slice(0,40),...fields},{headers:h}):
      new Response(null,{status,headers:h});
  };
  assert.deepEqual(await liveIssues(gateway,build,responder(401)),[]);
  assert.deepEqual(await liveIssues(example('region'),build,responder(404)),[]);
  for(const call of [responder(200),responder(401,{build:'other'}),responder(401,{db:'down'}),responder(401,{},{}),
    async()=>{throw Error('network');}])assert.ok((await liveIssues(gateway,build,call)).length);
});

test('regional configurations reject environment drift, exposed workers and duplicate jobs',()=>{
  const stage=example('staging'),worker=example('region'),prod=example('production');
  for(const site of [stage,prod,worker])validate(site,site.environment,config(site));
  assert.throws(()=>validate(stage,'production',config(stage)));
  assert.throws(()=>validate(prod,'production',config(stage)));
  assert.throws(()=>validate({...worker,bind:'0.0.0.0'},'production',config(worker)));
  assert.throws(()=>validate({...worker,jobs:['fees']},'production',config(worker)));
  assert.throws(()=>validate(prod,'production',config(prod)+'\nROUTING_TARGETS={"WEST":"http://west.example"}'));
  assert.match(proxy(stage,'blue'),/header_up -X-GG-Gateway/);
  assert.doesNotMatch(proxy(worker,'green'),/header_up -X-GG-Gateway/);
  assert.match(proxy(worker,'green'),/tls \/tls\/fullchain.pem/);
});

const blue={slot:'blue',id:'old'};
function simulate(fail=[]){
  const log=[];
  const hooks=Object.fromEntries(['check','preflight','start','ready','route','jobs','verifySecurity','commit','stop','close'].map(name=>[name,async value=>{
    const event=name+':'+(value?.id||value?.active?.id||'-');
    log.push(event);
    if(fail.includes(event))throw Error(event);
  }]));
  return {log,hooks};
}
test('only stop old slot after candidate, TLS and jobs are verified',async()=>{
  const {log,hooks}=simulate();
  await roll(blue,'new',hooks);
  assert.deepEqual(log,['check:old','preflight:new','start:new','ready:new','route:new','check:new','jobs:new','check:new','verifySecurity:new','commit:new','stop:old']);
});
test('unready candidates never receive traffic',async()=>{
  const {log,hooks}=simulate(['ready:new']);
  await assert.rejects(roll(blue,'new',hooks),/ready:new/);
  assert.equal(log.at(-1),'stop:new');
  assert.ok(!log.some(s=>s.startsWith('route:')));
});
test('same revision still requires matching image and job checks without recycling running services',async()=>{
  const {log,hooks}=simulate();
  hooks.verifyCurrent=()=>log.push('verify');
  await roll(blue,blue.id,hooks);
  assert.deepEqual(log,['check:old','verify']);
});
test('post-switch failures restore proxy, workers and old readiness before stopping candidate',async()=>{
  for(const fault of ['route:new','check:new','jobs:new','verifySecurity:new','commit:new']){
    const {log,hooks}=simulate([fault]);
    await assert.rejects(roll(blue,'new',hooks));
    assert.deepEqual(log.slice(-4),['route:old','jobs:old','check:old','stop:new']);
  }
});
test('failed recovery preserves both slots and raises a critical error',async()=>{
  const {log,hooks}=simulate(['jobs:new','route:old']);
  await assert.rejects(roll(blue,'new',hooks),/CRITICAL/);
  assert.ok(!log.some(s=>s.startsWith('stop:')));
});
test('first deployment fails closed without a previous release',async()=>{
  const {log,hooks}=simulate(['check:new']);
  await assert.rejects(roll(null,'new',hooks));
  assert.deepEqual(log.slice(-2),['close:-','stop:new']);
});
