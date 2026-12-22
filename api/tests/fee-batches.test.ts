import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {selection,checkAmount} from '../src/services/fee-batches.js';
import {feeRights} from '../src/services/manual-fees.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Partial payments leave a payable remainder or clear the invoice',()=>{
  checkAmount(100,200);
  checkAmount(123,123);
  for(const value of [0,99,101,201,100.5]) assert.throws(()=>checkAmount(value,200));
});
test('Family allocations are distinct even with differently cased UUIDs',()=>{
  const first={invoice:randomUUID(),amount:100,balance:200};
  const valid=(items:typeof first[])=>selection.safeParse({mode:'test',items}).success;
  assert.ok(valid([first,{...first,invoice:randomUUID()}]));
  assert.ok(!valid([first,{...first,invoice:first.invoice.toUpperCase()}]));
  assert.ok(!valid([first]));
});
test('Only parent payers can submit a family checkout, only plan managers issue batches',()=>{
  const parent={roleCode:'PARENT',disabledFeatures:new Set(),permissions:['fees.view','fees.pay','fees.plan.manage']} as TenantAccessProfile;
  assert.ok(feeRights(parent,'familyCheckout').pay);
  assert.throws(()=>feeRights(parent,'bulkIssue'));
  assert.throws(()=>feeRights({...parent,permissions:['fees.view']},'family'));
  const manager={...parent,roleCode:'SUPER_ADMIN'};
  assert.ok(feeRights(manager,'bulkPreview').manage);
  assert.throws(()=>feeRights(manager,'familyCheckout'));
});
