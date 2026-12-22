import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,transitions} from '../src/services/hostel.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

function actor(roleCode:string):TenantAccessProfile {
  return {roleCode,permissions:['hostel.view','hostel.manage','hostel.supervise','hostel.request','hostel.attendance.view','hostel.attendance.manage'],
    disabledFeatures:new Set(),accountId:'a',profileId:'p',tenantId:'t',campusId:'c',allowedCampusIds:['c'],
    roleCodes:[roleCode],isCompanyRole:false,isInstitutionAdminRole:false};
}
const pending={maker:'parent',state:'Pending',departure:new Date(1000),due:new Date(5000)};
test('family overrides do not grant supervisor access; only requesting parent can cancel',()=>{
  const parent=rights(actor('PARENT'));
  assert.ok(!parent.manage&&!parent.mark&&!parent.supervise);
  assert.deepEqual(transitions(pending,parent,'parent'),['Cancelled']);
  assert.deepEqual(transitions(pending,parent,'other'),[]);
  assert.equal(rights(actor('STUDENT')).request,false);
  assert.throws(()=>rights({...actor('SUPER_ADMIN'),disabledFeatures:new Set(['HOSTEL'])}));
});
test('warden cannot approve own request or check out outside approved window',()=>{
  const warden=rights(actor('HOSTEL_WARDEN'));
  assert.equal(warden.admin,false);
  assert.deepEqual(transitions(pending,warden,'parent',500),[]);
  const pass={...pending,state:'Approved'};
  assert.deepEqual(transitions(pass,warden,'staff',999),['Cancelled']);
  assert.deepEqual(transitions(pass,warden,'staff',1000),['Cancelled','Out']);
  assert.deepEqual(transitions(pass,warden,'staff',5000),['Cancelled']);
  assert.deepEqual(transitions({...pass,state:'Out'},warden,'staff',7000),['Returned']);
});
