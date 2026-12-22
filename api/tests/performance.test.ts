import test from 'node:test';
import assert from 'node:assert/strict';
import {SummaryCache} from '../src/services/summary-cache.js';
import {summary,issues} from '../src/services/monitoring.js';

test('summary cache isolates scopes, coalesces parallel misses and respects refresh and expiry',async()=>{
  let now=0,calls=0;
  const cache=new SummaryCache<number>(100,3,1024,()=>now);
  const load=async()=>++calls;
  assert.deepEqual(await Promise.all(Array.from({length:8},()=>cache.read('school1/campus1',load))),Array(8).fill(1));
  assert.equal(await cache.read('school2/campus1',load),2);
  assert.equal(await cache.read('school1/campus2',load),3);
  assert.equal(await cache.read('school1/campus1',load),1);
  assert.equal(await cache.read('school1/campus1',load,true),4);
  now=100;
  assert.equal(await cache.read('school1/campus1',load),5);
  assert.equal(cache.stats.joined,7);
});
test('oversize results, rejected promises and evicted summaries do not persist',async()=>{
  const cache=new SummaryCache<string>(10000,1,8);
  await assert.rejects(cache.read('x',async()=>{throw Error('unavailable');}));
  assert.equal(await cache.read('x',async()=>'long result'),'long result');
  assert.equal(await cache.read('x',async()=>'a'),'a');
  await cache.read('y',async()=>'b');
  assert.equal(await cache.read('x',async()=>'c'),'c');
});
test('monitoring reports pool saturation and peak sampled queue depth',()=>{
  const metrics=summary([{age:1,rss_mb:10,errors:{},histogram:[1],pool_stats:{max:10,total:10,idle:0,waiting:12}}]);
  assert.equal(metrics.peakWaiting,12);
  assert.deepEqual(issues(metrics,[],{},2,0),['Database pool congested']);
});
