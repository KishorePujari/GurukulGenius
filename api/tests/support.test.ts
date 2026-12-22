import test from 'node:test';
import assert from 'node:assert/strict';
import {controls,rights} from '../src/services/support.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const actor=(roleCode:string,permissions:string[],disabledFeatures=new Set<string>())=>
  ({roleCode,permissions,disabledFeatures} as TenantAccessProfile);
const ticket={own:false,assigned:false,claimed:false,state:'Open',department:'Finance',elevated:false};
test('Support is distinct from bot permissions and family overrides cannot grant queue access',()=>{
  assert.throws(()=>rights(actor('PARENT',['support.view','support.manage'])));
  const all=['support.ticket.view','support.ticket.manage','support.queue.finance'];
  assert.throws(()=>rights(actor('PRINCIPAL',all,new Set(['SUPPORT_TICKETING']))));
  assert.deepEqual(rights(actor('PARENT',all)).queues,[]);
  assert.deepEqual(rights(actor('STUDENT',all)).queues,[]);
});
test('Agent must own assignment to resolve; requester alone can close and rate',()=>{
  const x=rights(actor('ACCOUNTANT',['support.ticket.view','support.queue.finance']));
  assert.deepEqual(controls({...ticket,department:'General'},x),[]);
  assert.ok(!controls(ticket,x).includes('resolve'));
  assert.ok(controls({...ticket,assigned:true,claimed:true},x).includes('resolve'));
  assert.deepEqual(controls({...ticket,state:'Resolved'},x),[]);
  assert.deepEqual(controls({...ticket,state:'Resolved',own:true},x),['reopen','rate']);
  assert.deepEqual(controls({...ticket,state:'Closed',own:true},x),[]);
});
