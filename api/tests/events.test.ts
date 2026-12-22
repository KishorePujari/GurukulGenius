import test from 'node:test';
import assert from 'node:assert/strict';
import {draft,outcome,rights} from '../src/services/events.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Event permissions separate registration from management even with overrides',()=>{
  const actor=(roleCode:string,permissions=['lms.events.view','lms.events.register','lms.events.manage'])=>
    rights({roleCode,permissions} as TenantAccessProfile);
  assert.equal(actor('PARENT')?.manage,false);
  assert.equal(actor('STUDENT')?.parent,false);
  assert.equal(actor('TEACHER')?.register,false);
  assert.equal(actor('TEACHER',['lms.events.manage']),null);
});
test('Calendar validates event times, capacity, registration window and awards',()=>{
  const event={title:'Debate',description:'Public speaking',venue:'Hall',kind:'Competition',day:'2027-01-15',
    time:'10:30',deadline:'2027-01-14',capacity:10,consent:true};
  assert.ok(draft.safeParse(event).success);
  for(const p of [{time:'24:10'},{deadline:'2027-01-16'},{capacity:0},{consent:'true'}])
    assert.equal(draft.safeParse({...event,...p}).success,false);
  const result={student:'c3b08818-cec3-4a1f-90dc-c04b5a72825c',attended:true,award:'First place'};
  assert.ok(outcome.safeParse(result).success);
  assert.equal(outcome.safeParse({...result,attended:false}).success,false);
});
