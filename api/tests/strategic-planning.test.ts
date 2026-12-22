import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {request,simulate} from '../src/services/strategic-planning.js';

const budget={receipts:1000,teacherCost:2000,supportCost:1000,perStudent:100,fixed:5000,construction:0,additional:0};
const base={intake:40,growth:0,retention:100,teacherRatio:25,supportRatio:50,extraSeats:0,opening:1,budget};
const plan=request.parse({institutionId:randomUUID(),campusId:randomUUID(),yearId:randomUUID(),
  seats:100,teachers:3,support:2,horizon:3,scenarios:[base,{...base,opening:2,extraSeats:50,
    budget:{...budget,construction:20000,additional:1000}}]});

test('Enrollment capped, unplaced demand excluded, expansion funded once and hires retained',()=>{
  const [a,b]=simulate(plan,80,true).paths;
  assert.deepEqual(a.map(r=>r.unplaced),[20,40,40]);
  assert.deepEqual(b.map(r=>r.students),[100,140,150]);
  assert.deepEqual(b.map(r=>r.teacherHires),[1,2,0]);
  assert.deepEqual(b.map(r=>r.supportHires),[0,1,0]);
  assert.deepEqual(b.map(r=>r.budget?.investment),[0,20000,0]);
  assert.equal(b[0].budget?.cash,75000);
  assert.equal(b[1].budget?.cash,75000+140000-15000-14000-6000-20000);
  assert.equal(b[2].budget?.cash,b[1].budget!.cash+b[2].budget!.operating);
});
test('Staff do not disappear when enrollment shrinks; finance access is enforced',()=>{
  assert.throws(()=>simulate(plan,80,false));
  const s={...base,intake:0,retention:0,budget:undefined};
  const [row]=simulate({...plan,scenarios:[s,s]},100,false).paths[0];
  assert.equal(row.students,0);
  assert.equal(row.requiredTeachers,0);
  assert.equal(row.teachers,3);
  assert.equal(row.budget,null);
});
test('Reject invalid ratios, unmatched budgets, invalid opening years and client baseline',()=>{
  for(const change of [{teacherRatio:0},{growth:-101},{budget:undefined},{opening:4},{retention:101},{intake:2.5}]){
    assert.equal(request.safeParse({...plan,scenarios:[base,{...base,...change}]}).success,false);
  }
  assert.equal(request.safeParse({...plan,baseline:999}).success,false);
});
