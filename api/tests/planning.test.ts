import test from 'node:test';
import assert from 'node:assert/strict';
import {coverage,rights} from '../src/services/planning.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('extra periods cannot compensate for untouched units or count unpublished work',()=>{
  assert.deepEqual(coverage([{published:true,done:8,target:2},{published:true,done:0,target:4},
    {published:false,done:0,target:10}]),{percent:33,covered:2,target:6});
  assert.equal(coverage([]).percent,0);
});
test('planning grants cannot promote a family or teacher into campus management',()=>{
  const actor:TenantAccessProfile={permissions:['planning.view','planning.teach','planning.manage'],
    disabledFeatures:new Set(),roleCode:'PARENT',roleCodes:['PARENT'],accountId:'a',profileId:'p',
    tenantId:'t',campusId:'c',allowedCampusIds:['c'],isCompanyRole:false,isInstitutionAdminRole:false};
  assert.deepEqual(rights(actor),{family:true,manage:false,teach:false});
  assert.equal(rights({...actor,roleCode:'TEACHER'}).manage,false);
  assert.throws(()=>rights({...actor,disabledFeatures:new Set(['ACADEMIC_PLANNING'])}));
  assert.throws(()=>rights({...actor,permissions:[]}));
});
