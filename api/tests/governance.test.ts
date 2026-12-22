import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,transition} from '../src/services/governance.js';
import {reminder} from '../src/services/governance-reminders.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Governance requires both leadership and an active feature',()=>{
  const actor={roleCode:'PRINCIPAL',permissions:['governance.view'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.deepEqual(rights(actor),{institution:false,manage:false});
  assert.throws(()=>rights({...actor,roleCode:'PARENT'}));
  assert.throws(()=>rights({...actor,disabledFeatures:new Set(['GOVERNANCE'])}));
  assert.throws(()=>rights({...actor,permissions:['governance.manage']}));
});
test('Renewal, inspection and closure respect state and deadlines',()=>{
  const event={id:'id',owner:'a',due:'2027-06-30',action:'Renew' as const,revision:1,notes:'New certificate'};
  const due='2026-06-30';
  assert.equal(transition('Affiliation','Submitted',due,event),'Open');
  assert.throws(()=>transition('Affiliation','Submitted',event.due,event));
  assert.throws(()=>transition('Inspection','Open',due,event));
  assert.equal(transition('Inspection','Open',due,{...event,action:'Findings'}),'Corrective action');
  assert.throws(()=>transition('Inspection','Closed',due,{...event,action:'Findings'}));
});
test('Reminder milestones deduplicate catch-up across month boundaries',()=>{
  const due='2027-01-02';
  assert.equal(reminder(due,31,null).send,false);
  assert.equal(reminder(due,30,null).notice,'2026-12-03');
  assert.deepEqual(reminder(due,3,null),{send:true,notice:'2026-12-26',next:'2027-01-01'});
  assert.equal(reminder(due,2,'2026-12-26').send,false);
  assert.equal(reminder(due,0,'2027-01-01').send,true);
  assert.deepEqual(reminder(due,-10,null),{send:true,notice:'2027-01-03',next:null});
});
