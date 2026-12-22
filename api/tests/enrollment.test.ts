import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,transition,movement,assessment} from '../src/services/enrollment.js';
import {feeRights} from '../src/services/manual-fees.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
import type {Section} from '../src/repositories/enrollment.js';

const actor=(permissions:string[],roleCode='FRONT_DESK',disabled:string[]=[]):TenantAccessProfile=>({
  accountId:'a',profileId:'p',tenantId:'t',campusId:'c',allowedCampusIds:['c'],roleCode,roleCodes:[roleCode],
  isCompanyRole:false,isInstitutionAdminRole:false,permissions,disabledFeatures:new Set(disabled)
});

test('admission stages cannot skip verification or reserve a full section',()=>{
  assert.throws(()=>transition('Enquiry','reserve',false));
  assert.equal(transition('Enquiry','apply',false),'Applied');
  assert.equal(transition('Applied','schedule',false),'Scheduled');
  assert.equal(transition('Applied','exempt',false),'Qualified');
  assert.throws(()=>transition('Unsuccessful','reserve',false));
  assert.equal(transition('Unsuccessful','schedule',false),'Scheduled');
  assert.equal(transition('Qualified','reserve',true),'Waiting');
  assert.equal(transition('Reserved','reject',false),'Rejected');
  assert.throws(()=>transition('Rejected','approve',false));
  assert.equal(transition('Waiting','reserve',false),'Reserved');
  assert.equal(transition('Reserved','verify',false),'Verified');
  assert.equal(transition('Verified','approve',true),'Admitted');
  assert.throws(()=>transition('Reserved','approve',false));
  assert.throws(()=>transition('Admitted','cancel',false));
});
test('assessment pass marks are bounded and exemptions need approval authority',()=>{
  const exam={kind:'Written',venue:'Hall',maximum:50,pass:51,at:new Date().toISOString()};
  assert.throws(()=>assessment.parse(exam));
  assert.throws(()=>rights(actor(['admissions.manage']),'admissions','exempt'));
  assert.throws(()=>rights(actor(['admissions.manage']),'admissions','reject'));
});
test('online applicants cannot reserve, approve or inspect staff history',()=>{
  const parent=actor(['admissions.view','admissions.manage','admissions.approve','students.promote'],'PARENT');
  rights(parent,'admissions','enquire');
  rights(parent,'admissions','apply');
  for(const action of ['score','schedule','exempt','reject','verify'] as const)
    assert.throws(()=>rights(parent,'admissions',action));
  assert.throws(()=>rights(parent,'admissions','approve'));
  assert.throws(()=>rights(parent,'admissions','reserve'));
  assert.throws(()=>rights(parent,'lifecycle','history'));
  assert.throws(()=>rights(actor(['admissions.manage']),'admissions','approve'));
  assert.throws(()=>rights(actor(['admissions.manage'],'PRINCIPAL',['ADMISSIONS']),'admissions','enquire'));
  assert.throws(()=>rights(actor(['students.promote']),'lifecycle','issue'));
});
test('promotion changes course, detention retains it, section transfer retains year',()=>{
  const current={section:'1',course:'A',year:'1',start:'2026-04-01'};
  const next={id:'2',course:'A',year:'2',start:'2027-04-01'} as Section;
  movement('Detained',current,next);
  movement('Promoted',current,{...next,course:'B'});
  assert.throws(()=>movement('Promoted',current,next));
  assert.throws(()=>movement('Transferred',current,next));
  assert.throws(()=>movement('Detained',current,{...next,start:current.start}));
});
test('cashiers cannot create plans and family permissions never allow collection',()=>{
  const cashier=actor(['fees.collect'],'FEE_COLLECTOR');
  feeRights(cashier,'collect');
  assert.throws(()=>feeRights(cashier,'plan'));
  assert.throws(()=>feeRights(actor(['fees.view','fees.collect'],'PARENT'),'collect'));
  assert.throws(()=>feeRights(actor(['fees.manage']),'collect'));
  assert.throws(()=>feeRights(actor(['fees.collect'],'FEE_COLLECTOR',['FEES_MANAGEMENT']),'collect'));
});

test('concession review, refund and reconciliation require independent grants',()=>{
  const family=actor(['fees.view','fees.discount.request','fees.discount.review','fees.refund','fees.reconcile'],'PARENT');
  feeRights(family,'request');
  for (const op of ['review','refund','reconcile'] as const) {
    assert.throws(()=>feeRights(family,op));
    assert.throws(()=>feeRights(actor(['fees.collect']),op));
  }
  feeRights(actor(['fees.discount.review'],'PRINCIPAL'),'review');
  assert.throws(()=>feeRights(actor(['fees.discount.review']),'refund'));
  assert.throws(()=>feeRights(actor(['fees.refund'],'CAMPUS_ADMIN',['FEES_MANAGEMENT']),'refund'));
});
