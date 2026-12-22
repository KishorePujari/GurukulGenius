import test from 'node:test';
import assert from 'node:assert/strict';
import {configuration,acceptance,pilotReview} from '../src/services/pilot.js';
import {evaluate} from '../src/services/readiness.js';
import {env} from '../src/config.js';

const config={...env,NODE_ENV:'production',CORS_ORIGIN:'https://gateway.example',DEMO_MODE_ENABLED:false,
  AUTH_DEBUG_HINTS:false,FIREBASE_PUSH:true,JWT_ACCESS_SECRET:'a'.repeat(40),
  JWT_REFRESH_SECRET:'b'.repeat(40),STUDENT_PII_SECRET:'c'.repeat(40)};
const vars={DEPLOY_ENV:'production',GG_EDGE:'true',ROUTING_MODE:'gateway',HEALTH_RECORD_SECRET:'d'.repeat(40),
  GOVERNANCE_DOCUMENT_SECRET:'e'.repeat(40),ROUTING_SHARED_SECRET:'f'.repeat(40),MONITOR_ALERT_URL:'https://ops.example'};
const marker='a'.repeat(40)+'-123-1';
test('pilot configuration requires production runtime, build, distinct keys, alerts and push',()=>{
  const passes=(c=config,v=vars,m=marker)=>configuration(c,v,m).every(([ok])=>ok);
  assert.ok(passes());
  assert.ok(!passes(config,vars,'unverified'));
  assert.ok(!passes({...config,DEMO_MODE_ENABLED:true}));
  assert.ok(!passes({...config,FIREBASE_PUSH:false,NOTIF_PROVIDER_MODE:'mock'}));
  assert.ok(!passes(config,{...vars,MONITOR_ALERT_URL:'http://ops.example'}));
  assert.ok(!passes(config,{...vars,HEALTH_RECORD_SECRET:config.JWT_ACCESS_SECRET}));
});

test('pilot requires every acceptance and automated check; monitoring failure never disables suspension',()=>{
  const row={state:'ONBOARDING',server:'LOCAL',routed:true,active:true,campus:true,year:true,admin:true,
    classes:true,subjects:true,reviewed:true,teacher:true,students:true};
  const approvals=Object.fromEntries(Object.keys(acceptance).map(key=>[key,'QA-1']));
  const pilot=pilotReview(row,{isolated:true,dated:true,linked:true,approvals},true,
    [{scope:'LOCAL',healthy:true,detail:'ok'}]);
  pilot.checks.splice(0,4,...configuration(config,vars,marker).map(([done,label])=>({done,label,key:label,required:true})));
  assert.deepEqual(evaluate(row,true,pilot).actions,['LAUNCH']);
  assert.deepEqual(evaluate(row,false,pilot).actions,[]);
  for(const check of pilot.checks){
    check.done=false;
    assert.equal(evaluate(row,true,pilot).ready,false);
    assert.deepEqual(evaluate({...row,state:'LIVE'},true,pilot).actions,['SUSPEND']);
    check.done=true;
  }
  const blocked=pilotReview(row,{approvals:{}},false,[]);
  assert.ok(blocked.checks.slice(-2).every(c=>!c.done));
  assert.equal(blocked.editable,false);
});
