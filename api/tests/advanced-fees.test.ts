import test from 'node:test';
import assert from 'node:assert/strict';
import {schedule,splitPlan,lateCharge} from '../src/services/fee-schedule.js';
import {feeRights} from '../src/services/manual-fees.js';
import {reminderStage} from '../src/services/fee-automation.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const lines=[{name:'Books',amount:10001},{name:'Lab',amount:20003}];
const year={start:'2028-01-01',end:'2028-12-31'};
test('calendar schedules clamp dates without drifting and preserve every paise',()=>{
  for (const cycle of ['Monthly','Quarterly']) {
    const parts=splitPlan(lines,'2028-01-31',schedule.parse({cycle,count:3}),year);
    assert.deepEqual(parts.map(x=>x.due),cycle==='Monthly'?['2028-01-31','2028-02-29','2028-03-31']:
      ['2028-01-31','2028-04-30','2028-07-31']);
    for (const line of lines) assert.equal(parts.flatMap(x=>x.components).filter(x=>x.name===line.name)
      .reduce((n,x)=>n+x.amount,0),line.amount);
  }
});
test('term and custom splits require exact totals and ordered in-year dates',()=>{
  const rules=schedule.parse({cycle:'Term',dates:['2028-05-01'],amounts:[15000,15004]});
  const parts=splitPlan(lines,'2028-02-01',rules,year);
  assert.equal(parts[1].components.reduce((n,x)=>n+x.amount,0),15004);
  for (const change of [{dates:['2028-02-01']},{dates:['2029-01-01']},{amounts:[1,2]}])
    assert.throws(()=>splitPlan(lines,'2028-02-01',{...rules,cycle:'Custom',...change},year));
});
test('daily charges stop at cap, fixed charges apply once, reminders fire at three stages',()=>{
  const rule={kind:'Daily' as const,rate:300,cap:500,grace:2};
  assert.equal(lateCharge(rule,2,0),0);
  assert.equal(lateCharge(rule,3,0),300);
  assert.equal(lateCharge(rule,4,300),200);
  assert.equal(lateCharge(rule,5,500),0);
  assert.equal(lateCharge({...rule,kind:'Fixed'},5,300),0);
  assert.deepEqual([-3,0,1,3].map(d=>reminderStage(d,3)),['due soon','due today',undefined,'overdue']);
  assert.equal(reminderStage(0,null),undefined);
});
test('reports require dedicated grants and cannot be opened by a parent',()=>{
  const a={roleCode:'SUPER_ADMIN',permissions:['fees.report.view'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.equal(feeRights(a,'report').export,false);
  assert.throws(()=>feeRights(a,'export'));
  a.permissions.push('fees.report.export');
  assert.ok(feeRights(a,'export').export);
  assert.throws(()=>feeRights({...a,roleCode:'PARENT',permissions:[...a.permissions,'fees.view']},'report'));
  assert.throws(()=>feeRights({...a,disabledFeatures:new Set(['FEES_MANAGEMENT'])},'export'));
});
