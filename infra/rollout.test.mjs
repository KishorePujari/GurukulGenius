import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {roll,proxy,validate} from './rollout.mjs';

const example=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url),'utf8'));
const config=site=>['DEPLOY_ENV='+site.environment,'DATABASE_URL=postgresql://db/fixture',
  'MONITOR_WORKERS='+site.jobs.join(','),...['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','STUDENT_PII_SECRET','ROUTING_SHARED_SECRET']
    .map(key=>key+'='+randomUUID())].join('\n');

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
  const hooks=Object.fromEntries(['check','preflight','start','ready','route','jobs','commit','stop','close'].map(name=>[name,async value=>{
    const event=name+':'+(value?.id||value?.active?.id||'-');
    log.push(event);
    if(fail.includes(event))throw Error(event);
  }]));
  return {log,hooks};
}
test('only stop old slot after candidate, TLS and jobs are verified',async()=>{
  const {log,hooks}=simulate();
  await roll(blue,'new',hooks);
  assert.deepEqual(log,['check:old','preflight:new','start:new','ready:new','route:new','check:new','jobs:new','check:new','commit:new','stop:old']);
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
  for(const fault of ['route:new','check:new','jobs:new','commit:new']){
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
