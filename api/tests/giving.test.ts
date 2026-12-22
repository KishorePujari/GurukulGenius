import test from 'node:test';
import assert from 'node:assert/strict';
import {decision} from '../src/services/giving-payments.js';
import {installments} from '../src/services/giving-subscriptions.js';
import {donation} from '../src/services/public-giving.js';
import {randomUUID} from 'node:crypto';
test('Public donations require explicit consent and a supported duration',()=>{
  const v={amount:1000,cycles:3,mode:'test',consent:true,institutionId:randomUUID(),code:randomUUID(),key:'a'.repeat(64)};
  assert.notEqual(donation.parse(v).key,v.key);
  for(const bad of [{cycles:0},{amount:0},{amount:99.5},{consent:false},{merchant:'another'}])
    assert.throws(()=>donation.parse({...v,...bad}));
});
test('Only paid invoices on the original mandate can settle installments',()=>{
  const p={provider:'sub_one',plan:'plan_one',cycles:3,amount:'2500'} as Parameters<typeof installments>[0];
  const sub={id:p.provider,plan_id:p.plan,total_count:3,quantity:1,paid_count:1,status:'cancelled'};
  const invoice={id:'inv_1',status:'paid',payment_id:'pay_a',subscription_id:p.provider,amount:2500,amount_paid:2500,currency:'INR'};
  assert.equal(installments(p,sub,{items:[]}).done,false);
  assert.equal(installments(p,sub,{items:[invoice]}).done,true);
  for(const bad of [{amount_paid:10},{currency:'USD'},{subscription_id:'sub_other'}])
    assert.throws(()=>installments(p,sub,{items:[{...invoice,...bad}]}));
});
import {receiptPdf} from '../src/services/giving-pdf.js';
import {utilizationPdf} from '../src/services/giving-pdf.js';
import {calculate} from '../src/services/giving-utilization.js';
test('Certificate excludes commitments from utilized funds',async()=>{
  const summary=calculate({id:'fund',title:'Student support',kind:'Scholarship',received:'10000',reserved:'500',restriction:'Scholarships'},
    [{category:'Scholarships',committed:'3000',paid:'2000'}],[{status:'Approved',amount:'2500'},{status:'Pending',amount:'500'}]);
  assert.equal(summary.used,'4500');
  assert.equal(summary.reserved,'2000');
  assert.equal(summary.available,'3500');
  const pdf=await utilizationPdf({number:'UC-3',issued:new Date(),snapshot:{...summary,school:'School',campus:'Main',beneficiaries:2}});
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
});
test('Refunded receipt renders as PDF without loading remote logos',async()=>{
  const pdf=await receiptPdf({number:'GIV-1',school:'Demo school',campus:'Main',kind:'Donation',
    donor:'Test donor',campaign:'Library',day:'2026-01-01',amount:'10000',method:'Bank',
    logo:'https://invalid.example/logo.png',reference:'REF123',refunded:'2026-01-02'});
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
});
import {verifyLink} from '../src/services/billing.js';

test('Only one captured payment on the correct live link is recognized',()=>{
  const intent={reference:'ref',amount:100,provider:'plink_123'};
  const value={id:intent.provider,reference_id:'ref',currency:'INR',amount:100,amount_paid:100,
    short_url:'https://rzp.io/link',status:'paid',payments:[{payment_id:'pay_123',status:'captured'}]};
  const link=verifyLink(intent,value);
  assert.deepEqual(decision(link,'live'),{payment:'pay_123',status:'Paid'});
  assert.equal(decision(link,'test').status,'Test paid');
  assert.equal(decision({...link,payments:[]},'live').status,'Review');
  assert.equal(decision({...link,status:'partially_paid'},'live').status,'Review');
  assert.throws(()=>verifyLink(intent,{...value,amount_paid:50}));
  assert.throws(()=>verifyLink(intent,{...value,reference_id:'other'}));
});
import {rights,balance} from '../src/services/giving.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Only verified receipts fund awards and pending awards reserve balances',()=>{
  const allocations=['Pending','Approved','Rejected','Cancelled'].map(status=>({status,amount:'500'}));
  assert.deepEqual(balance('1250',allocations),{available:'250',pending:'500',approved:'500'});
  assert.equal(balance('9007199254740999',allocations).available,'9007199254739999');
});
test('Financial permissions do not grant managers or learners extra access',()=>{
  const actor={roleCode:'PRINCIPAL',permissions:['giving.view','giving.manage','fees.collect','fees.discount.request','alumni.view'],
    disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.equal(rights(actor).collect,true);
  assert.equal(rights({...actor,disabledFeatures:new Set(['FEES_MANAGEMENT'])}).award,false);
  assert.throws(()=>rights({...actor,disabledFeatures:new Set(['GIVING'])}));
  assert.throws(()=>rights({...actor,roleCode:'PARENT'}));
  assert.deepEqual(rights({...actor,roleCode:'STUDENT'}),{graduate:true,manage:false,collect:false,award:false});
  assert.throws(()=>rights({...actor,roleCode:'ALUMNI_USER',disabledFeatures:new Set(['ALUMNI'])}));
});
