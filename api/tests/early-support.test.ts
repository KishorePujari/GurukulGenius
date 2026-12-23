import test from 'node:test';
import assert from 'node:assert/strict';
import {signal} from '../src/services/early-support.js';
import type {Source} from '../src/repositories/early-support.js';

const sample=(source:Source,score:number,total:number,recent=true)=>({source,score,total,recent,student:'test'});
test('missing evidence is not zero and small samples are not flagged',()=>{
  assert.equal(signal('Exams',[]).score,null);
  assert.equal(signal('Homework',[sample('Homework',0,2)]).reason,'');
  assert.equal(signal('Behaviour',[sample('Behaviour',67,3)]).reason,'');
  assert.ok(signal('Behaviour',[sample('Behaviour',33,3)]).reason);
});
test('declines use comparable windows and thresholds respect minimum evidence',()=>{
  const now=sample('Assessments',70,2);
  assert.equal(signal('Assessments',[now,sample('Assessments',85,1,false)]).reason,'');
  assert.equal(signal('Assessments',[now,sample('Assessments',85,2,false)]).reason,'Down 15 points');
  assert.equal(signal('Attendance',[sample('Attendance',85,10)]).reason,'');
  assert.equal(signal('Attendance',[sample('Attendance',80,10)]).target,85);
  assert.equal(signal('Exams',[sample('Exams',50,1)]).target,60);
});
