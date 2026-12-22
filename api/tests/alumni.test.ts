import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,transitions} from '../src/services/alumni.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
test('Alumni management cannot be granted through a learner or parent role',()=>{
  const actor=(roleCode:string,disabled:string[]=[])=>({roleCode,disabledFeatures:new Set(disabled),
    permissions:['alumni.view','alumni.manage']} as TenantAccessProfile);
  assert.throws(()=>rights(actor('PARENT')));
  assert.throws(()=>rights(actor('PRINCIPAL',['ALUMNI'])));
  assert.equal(rights(actor('STUDENT')).manage,false);
  assert.equal(rights(actor('ALUMNI_USER')).manage,false);
  assert.equal(rights(actor('ALUMNI_COORDINATOR')).manage,true);
});
test('Only candidates decide offers and terminal applications cannot advance',()=>{
  assert.deepEqual(transitions('Offered',true),[]);
  assert.deepEqual(transitions('Offered',false),['Accepted','Declined']);
  assert.deepEqual(transitions('Applied',false),['Withdrawn']);
  for(const state of ['Accepted','Rejected','Withdrawn','Declined'])
    for(const manage of [true,false])assert.deepEqual(transitions(state,manage),[]);
});
