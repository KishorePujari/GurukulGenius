import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {feeRights} from '../src/services/manual-fees.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
import {verifyRefund} from '../src/services/fee-refunds.js';
import type {Job} from '../src/repositories/fee-adjustments.js';

test('Credit and refund approvals use dedicated grants; live requests require opt-in',t=>{
  const original=process.env;
  t.after(()=>{process.env=original;});
  process.env={...original,FEE_ALLOW_LIVE_REFUNDS:'false'};
  const admin={roleCode:'SUPER_ADMIN',permissions:['fees.view','fees.refund'],disabledFeatures:new Set()} as TenantAccessProfile;
  for(const op of ['advance','applyCredit','cancel','credit','refundReview','gatewayRefund'] as const)
    assert.throws(()=>feeRights(admin,op));
  process.env.FEE_ALLOW_LIVE_REFUNDS='true';
  assert.ok(feeRights(admin,'gatewayRefund').gatewayRefund);
  const parent={...admin,roleCode:'PARENT',permissions:['fees.view','fees.credit.manage','fees.cancel','fees.refund.approve']};
  assert.ok(feeRights(parent,'credit').family);
  for(const op of ['applyCredit','cancel','advance','refundReview'] as const) assert.throws(()=>feeRights(parent,op));
});
test('Refund uses original family charge, allocated amount, stable key and read-only polling',async t=>{
  const j={id:randomUUID(),intent:randomUUID(),link:'plink_example',total:'9000',amount:'1500'} as Job;
  const calls:RequestInit[]=[];
  let status='pending',amount=1500;
  t.mock.method(globalThis,'fetch',async(url:unknown,options:RequestInit)=>{
    calls.push(options);
    return Response.json(String(url).includes('payment_links/')?{id:j.link,amount:9000,amount_paid:9000,reference_id:j.intent,
      short_url:'https://rzp.io/i/test',currency:'INR',status:'paid',payments:[{payment_id:'pay_example'}]}:
      {id:'rfnd_example',payment_id:'pay_example',receipt:j.id,amount,status,currency:'INR'});
  });
  for(let n=0;n<2;n++) assert.equal((await verifyRefund(j,'mock','secret')).status,'pending');
  assert.equal(calls[1].method,'POST');
  assert.equal((calls[1].headers as Record<string,string>)['X-Refund-Idempotency'],j.id);
  assert.equal(calls[1].body,calls[3].body);
  assert.equal(JSON.parse(String(calls[1].body)).amount,1500);
  j.refund='rfnd_example';
  status='processed';
  assert.equal((await verifyRefund(j,'mock','secret')).status,'processed');
  assert.equal(calls[5].method,'GET');
  amount=1600;
  await assert.rejects(verifyRefund(j,'mock','secret'));
});
