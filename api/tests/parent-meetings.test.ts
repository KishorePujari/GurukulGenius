import test from 'node:test';
import assert from 'node:assert/strict';
import {participant,slot,summary} from '../src/services/parent-meetings.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Meeting permissions require the matching participant role',()=>{
  const role=(roleCode:string,...permissions:string[])=>participant({roleCode,permissions} as TenantAccessProfile);
  assert.equal(role('TEACHER','lms.ptm.manage'),'Teacher');
  assert.equal(role('PARENT','lms.ptm.book'),'Parent');
  assert.equal(role('PARENT','lms.ptm.manage'),null);
  assert.equal(role('TEACHER','lms.ptm.book'),null);
  assert.equal(role('STUDENT','lms.ptm.book','lms.ptm.manage'),null);
});
test('Meeting duration, location, action owners and targets are validated',()=>{
  const p={starts:'2027-01-10T10:00:00Z',venue:'Room 3',minutes:20};
  assert.ok(slot.safeParse(p).success);
  for(const change of [{minutes:4},{minutes:121},{venue:' '},{starts:'2027-01-10'}])
    assert.equal(slot.safeParse({...p,...change}).success,false);
  const goal={owner:'Student',task:'Read',due:'2027-01-20',baseline:'One page',target:'Three pages'};
  const plan={feedback:'Improved',notes:'Read together',goals:[goal]};
  assert.ok(summary.safeParse(plan).success);
  for(const goals of [Array(6).fill(goal),[{...goal,owner:'Unknown'}],[{...goal,target:''}]])
    assert.equal(summary.safeParse({...plan,goals}).success,false);
});
