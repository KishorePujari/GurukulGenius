import test from 'node:test';
import assert from 'node:assert/strict';
import {due,severity} from '../src/services/executive-reporting.js';

test('Monday digest uses Indian local time, catches up on the same day and does not repeat',()=>{
  const s={hour:0,weekday:1,cadence:'weekly' as const,alerts:false,lastDigest:null};
  const monday=new Date('2026-05-31T18:30:00Z');
  assert.equal(due(s,new Date('2026-05-31T18:29:59Z')).digest,false);
  assert.deepEqual(due(s,monday),{day:'2026-06-01',digest:true});
  assert.equal(due({...s,lastDigest:'2026-06-01'},monday).digest,false);
  assert.equal(due({...s,hour:8},monday).digest,false);
  assert.equal(due({...s,hour:8},new Date('2026-06-01T07:00:00Z')).digest,true);
  assert.equal(due({...s,cadence:'off'},monday).digest,false);
});
test('Warnings use direction of goal, including negative net and zero limits',()=>{
  assert.equal(severity('net',-101,-100),'breach');
  assert.equal(severity('net',-95,-100),'warning');
  assert.equal(severity('overdue',90,100),'warning');
  assert.equal(severity('overdue',89,100),'met');
  assert.equal(severity('overdue',1,0),'breach');
  assert.equal(severity('overdue',0,0),'met');
  assert.equal(severity('passRate',79,80),'breach');
});
