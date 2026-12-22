import test from 'node:test';
import assert from 'node:assert/strict';
import {category,expected,summary,issues} from '../src/services/monitoring.js';
import {canRoute} from '../src/services/routing.js';

test('error categories exclude identifiers and raw input',()=>{
  assert.equal(category('/v1/fees/private-account?token=example',503),'fees 503');
  assert.equal(category('/v1/private-name/secret',500),'other 500');
});
test('weighted latency and incident thresholds across instances',()=>{
  const data=summary([{histogram:[18,0,0,0,0,0,0,0],age:2,errors:{},rss_mb:85},
    {histogram:[0,0,0,0,0,2,0,0],age:14,errors:{'fees 502':3},rss_mb:95}]);
  assert.equal(data.p95,5000);
  assert.equal(data.count,20);
  assert.deepEqual(issues(data,[],{},1,0),['API p95 over 2 seconds','Elevated API errors']);
  assert.deepEqual(issues({...data,p95:2000,failed:0},[],{},1,0),[]);
});
test('stalled and failed jobs are distinguished from healthy idle services',()=>{
  const jobs=expected('billing');
  const data=summary([]);
  assert.deepEqual(issues(data,[{job:'billing',age:1500,healthy:true}],jobs,null,1200),
    ['Database unavailable','Delivery backlog','API heartbeat missing','billing heartbeat missing']);
  assert.deepEqual(issues({...data,age:10},[{job:'billing',age:20,healthy:false}],jobs,2,0),['billing job failed']);
  assert.throws(()=>expected('unknown'));
});
test('monitoring requires both company scope and platform permission',()=>{
  const profile={isCompanyRole:true,permissions:['capability.software.manage']} as Parameters<typeof canRoute>[0];
  assert.ok(canRoute(profile));
  assert.ok(!canRoute({...profile,isCompanyRole:false}));
  assert.ok(!canRoute({...profile,permissions:[]}));
});
