import test from 'node:test';
import assert from 'node:assert/strict';
import {checkSeat,specialRights} from '../src/services/special-collections.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Special collections need both module permissions and the correct role',()=>{
  const actor={roleCode:'PARENT',permissions:['fees.view','circular.view'],disabledFeatures:new Set()} as TenantAccessProfile;
  assert.equal(specialRights(actor),'parent');
  assert.equal(specialRights({...actor,roleCode:'STUDENT'}),undefined);
  assert.equal(specialRights({...actor,disabledFeatures:new Set(['CIRCULARS'])}),undefined);
  const admin={...actor,roleCode:'SUPER_ADMIN',permissions:['fees.plan.manage']};
  assert.equal(specialRights(admin),undefined);
  assert.equal(specialRights({...admin,permissions:[...admin.permissions,'circular.manage']}),'manager');
});
test('No duplicate, full or closed registration; expiry permits retry',()=>{
  const event={capacity:1,taken:0,closed:false};
  for(const status of ['Reserved','Confirmed','Review']){
    assert.throws(()=>checkSeat({...event,status},true));
    assert.throws(()=>checkSeat({...event,status},false));
  }
  assert.throws(()=>checkSeat({...event,taken:1},true));
  assert.throws(()=>checkSeat({...event,closed:true},true));
  checkSeat({...event,status:'Expired'},true);
  checkSeat({...event,taken:1},false);
});
